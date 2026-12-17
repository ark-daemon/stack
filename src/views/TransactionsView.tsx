import React, {lazy, Suspense, useDeferredValue, useEffect, useMemo, useRef, useState} from 'react';
import {
  ArrowLeftRight,
  ArrowUpDown,
  Calendar as CalendarIcon,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Gift,
  Hash,
  MoreVertical,
  Plus,
  RotateCcw,
  Scale,
  Search,
  SlidersHorizontal,
  StickyNote,
  Trash2,
  Upload,
  Wallet,
  X,
} from '../components/icons';
import {CategoryIcon} from '../components/CategoryIcon';
import {FloatingPopover} from '../components/FloatingPopover';
import {MerchantLogo, hasMerchantLogo} from '../components/MerchantLogo';
import {MoneyText} from '../components/MoneyText';
import {SelectDropdown} from '../components/SelectDropdown';
import {SheetModal} from '../components/SheetModal';
import {SpaceDropdown} from '../components/SpaceDropdown';
import {Tooltip} from '../components/Tooltip';
import {
  useFinanceActions,
  useFinanceAuth,
  useFinanceLedger,
  useFinanceUI,
  usePrivacyMode,
} from '../context/FinanceContext';
import {toast} from 'sonner';

const TransactionModal = lazy(() =>
  import('../components/TransactionModal').then((m) => ({default: m.TransactionModal}))
);
import {isExcludedFromCashflow} from '../lib/financeMetrics';
import {
  isBalanceAdjustmentTransaction,
  resolveTransactionBaseAmount,
} from '../lib/ledgerEngine';
import {
  buildAccountSelectGroups,
  buildGroupedCategorySelectGroups,
} from '../lib/selectOptions';
import {
  formatCalendarCompact,
  formatCurrency,
  formatDayHeading,
  formatMonthLabel,
  formatRelativeDate,
  formatShortDate,
  formatTimeLabel,
  getAvatarColorClass,
  getCurrentMonthKey,
  getCurrentTimeHHMM,
  getInitials,
  getTodayISO,
  shiftIsoDate,
  shiftMonthKey,
} from '../lib/format';
import {triggerHaptic} from '../lib/haptics';
import {useTriggerOriginAnimation} from '../lib/triggerOrigin';
import {
  CATEGORY_COLOR_META,
  type ScopeFilter,
  type Transaction,
  type TransactionType,
} from '../types/finance';

interface TransactionsViewProps {
  onOpenQuickEntry: () => void;
  onOpenCsvImport?: () => void;
  initialSearchQuery?: string;
  onConsumedInitialSearch?: () => void;
}

type DateRangeMode = 'today' | 'week' | 'month' | 'custom' | 'all';
type TypeFilter = 'all' | TransactionType;
type SortOption = 'newest' | 'oldest' | 'amount_desc' | 'amount_asc';
type DensityMode = 'compact' | 'comfortable';

const WEEKDAY_HEADERS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const TX_PAGE_SIZE = 60;
const DENSITY_STORAGE_KEY = 'stakd_tx_density_v1';
const RANGE_STORAGE_KEY = 'stakd_tx_range_v2';
const TX_FILTERS_SESSION_KEY = 'stakd_tx_filters_v1';

interface SavedTxFilters {
  sortBy?: SortOption;
  typeFilter?: TypeFilter;
  categoryFilter?: string;
  accountFilter?: string;
  selectedTags?: string[];
  scopeFilter?: ScopeFilter;
  memberFilter?: string;
}

function readSavedTxFilters(): SavedTxFilters {
  try {
    const raw = window.sessionStorage.getItem(TX_FILTERS_SESSION_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as SavedTxFilters;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

const LONG_MONTH_FMT = new Intl.DateTimeFormat('en-US', {month: 'long'});
const SHORT_MONTH_FMT = new Intl.DateTimeFormat('en-US', {month: 'short'});

const PERIOD_OPTIONS: {value: DateRangeMode; label: string}[] = [
  {value: 'today', label: 'Today'},
  {value: 'week', label: '7 Days'},
  {value: 'month', label: 'This Month'},
  {value: 'custom', label: 'Custom'},
  {value: 'all', label: 'All Dates'},
];

const SORT_OPTIONS: {id: SortOption; label: string}[] = [
  {id: 'newest', label: 'Newest first'},
  {id: 'oldest', label: 'Oldest first'},
  {id: 'amount_desc', label: 'Highest amount'},
  {id: 'amount_asc', label: 'Lowest amount'},
];

function getTxTimestampMs(tx: Transaction): number {
  if (tx.date && tx.time && /^\d{1,2}:\d{2}$/.test(tx.time)) {
    const [h, m] = tx.time.split(':').map(Number);
    const [y, mo, d] = tx.date.split('-').map(Number);
    if (y && mo && d) {
      return new Date(y, mo - 1, d, h || 0, m || 0).getTime();
    }
  }
  const ts = tx.createdAt;
  if (typeof ts === 'string') {
    const ms = Date.parse(ts);
    return Number.isFinite(ms) ? ms : 0;
  }
  return 0;
}

function buildDateSearchHaystack(isoDate: string): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) {
    return isoDate.toLowerCase();
  }
  const [y, m, d] = parts;
  const dateObj = new Date(y, m - 1, d);
  const mm = String(m).padStart(2, '0');
  const dd = String(d).padStart(2, '0');
  const longMonth = LONG_MONTH_FMT.format(dateObj);
  const shortMonth = SHORT_MONTH_FMT.format(dateObj);
  return [
    isoDate,
    `${mm}/${dd}`,
    `${m}/${d}`,
    `${shortMonth} ${d} ${y}`,
    `${longMonth} ${d} ${y}`,
    formatDayHeading(isoDate),
    formatRelativeDate(isoDate),
  ]
    .join(' ')
    .toLowerCase();
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const HighlightText: React.FC<{text: string; tokens: string[]}> = ({text, tokens}) => {
  if (tokens.length === 0 || !text) return <>{text}</>;
  const uniqueTokens = Array.from(new Set(tokens.filter(Boolean))).sort(
    (a, b) => b.length - a.length
  );
  if (uniqueTokens.length === 0) return <>{text}</>;
  const regex = new RegExp(`(${uniqueTokens.map(escapeRegExp).join('|')})`, 'gi');
  const parts = text.split(regex);
  return (
    <>
      {parts.map((part, idx) =>
        uniqueTokens.some((tok) => tok.toLowerCase() === part.toLowerCase()) ? (
          <mark
            key={idx}
            className="rounded bg-[#E6E6FA] dark:bg-[#21203B] px-0.5 text-brand-ink"
          >
            {part}
          </mark>
        ) : (
          <React.Fragment key={idx}>{part}</React.Fragment>
        )
      )}
    </>
  );
};

const SwipeableTxRow: React.FC<{
  disabled?: boolean;
  allowOverflow?: boolean;
  onDuplicate: () => void;
  onDelete: () => void;
  children: React.ReactNode;
}> = ({disabled = false, allowOverflow = false, onDuplicate, onDelete, children}) => {
  const rowRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const dupBgRef = useRef<HTMLDivElement | null>(null);
  const dupLabelRef = useRef<HTMLSpanElement | null>(null);
  const delBgRef = useRef<HTMLDivElement | null>(null);
  const delLabelRef = useRef<HTMLSpanElement | null>(null);
  const startRef = useRef<{x: number; y: number; pointerId: number} | null>(null);
  const axisRef = useRef<'none' | 'x' | 'y'>('none');
  const didSwipeRef = useRef(false);
  const crossedThresholdRef = useRef<'none' | 'left' | 'right'>('none');
  const offsetRef = useRef(0);
  const onDuplicateRef = useRef(onDuplicate);
  const onDeleteRef = useRef(onDelete);
  onDuplicateRef.current = onDuplicate;
  onDeleteRef.current = onDelete;

  const THRESHOLD = 72;
  const MAX_DRAG = 112;

  const applyVisualOffset = (next: number, isDragging: boolean) => {
    const contentEl = contentRef.current;
    if (contentEl) {
      contentEl.style.willChange = isDragging ? 'transform' : '';
      contentEl.style.transition = isDragging ? 'none' : 'transform 150ms cubic-bezier(0.23, 1, 0.32, 1)';
      contentEl.style.transform = Math.abs(next) > 0.5 ? `translate3d(${next}px, 0, 0)` : '';
    }
    const rowEl = rowRef.current;
    if (rowEl) {
      rowEl.style.overflow = Math.abs(next) > 1 ? 'hidden' : '';
    }
    const dupEl = dupBgRef.current;
    if (dupEl) {
      const showDup = next > 1;
      dupEl.style.display = showDup ? 'flex' : 'none';
      if (showDup) {
        const armed = next >= THRESHOLD;
        dupEl.dataset.armed = armed ? 'true' : 'false';
        if (dupLabelRef.current) {
          dupLabelRef.current.textContent = armed ? 'Release to duplicate' : 'Duplicate';
        }
      }
    }
    const delEl = delBgRef.current;
    if (delEl) {
      const showDel = next < -1;
      delEl.style.display = showDel ? 'flex' : 'none';
      if (showDel) {
        const armed = next <= -THRESHOLD;
        delEl.dataset.armed = armed ? 'true' : 'false';
        if (delLabelRef.current) {
          delLabelRef.current.textContent = armed ? 'Release to delete' : 'Delete';
        }
      }
    }
  };

  const resetSwipe = () => {
    startRef.current = null;
    axisRef.current = 'none';
    crossedThresholdRef.current = 'none';
    offsetRef.current = 0;
    applyVisualOffset(0, false);
  };

  // Native non-passive touch listeners so iOS Safari never steals horizontal swipes
  // for vertical scroll or fires premature pointercancel mid-swipe.
  useEffect(() => {
    const el = rowRef.current;
    if (!el || disabled) return;

    let touchId: number | null = null;
    let startX = 0;
    let startY = 0;
    let axis: 'none' | 'x' | 'y' = 'none';

    const findTouch = (list: TouchList, id: number): Touch | null => {
      for (let i = 0; i < list.length; i += 1) {
        if (list[i].identifier === id) return list[i];
      }
      return null;
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      const targetEl = e.target as HTMLElement | null;
      if (targetEl?.closest('[data-no-swipe="true"]')) return;
      const t = e.touches[0];
      touchId = t.identifier;
      startX = t.clientX;
      startY = t.clientY;
      axis = 'none';
      didSwipeRef.current = false;
      crossedThresholdRef.current = 'none';
      offsetRef.current = 0;
    };

    const onTouchMove = (e: TouchEvent) => {
      if (touchId === null) return;
      const t = findTouch(e.touches, touchId);
      if (!t) return;

      const dx = t.clientX - startX;
      const dy = t.clientY - startY;

      if (axis === 'none') {
        if (Math.abs(dy) > 9 && Math.abs(dy) > Math.abs(dx)) {
          axis = 'y';
          return;
        }
        if (Math.abs(dx) > 7 && Math.abs(dx) > Math.abs(dy) * 1.1) {
          axis = 'x';
          didSwipeRef.current = true;
        } else {
          return;
        }
      }

      if (axis !== 'x') return;

      if (e.cancelable) {
        e.preventDefault();
      }

      let next = dx;
      if (Math.abs(next) > THRESHOLD) {
        const extra = Math.abs(next) - THRESHOLD;
        next = Math.sign(next) * Math.min(MAX_DRAG, THRESHOLD + extra * 0.35);
      }
      offsetRef.current = next;
      applyVisualOffset(next, true);

      if (next <= -THRESHOLD && crossedThresholdRef.current !== 'left') {
        crossedThresholdRef.current = 'left';
        triggerHaptic('selection');
      } else if (next >= THRESHOLD && crossedThresholdRef.current !== 'right') {
        crossedThresholdRef.current = 'right';
        triggerHaptic('selection');
      } else if (Math.abs(next) < THRESHOLD && crossedThresholdRef.current !== 'none') {
        crossedThresholdRef.current = 'none';
      }
    };

    const finishTouch = (cancelled: boolean) => {
      if (touchId === null) return;
      const wasHorizontal = axis === 'x';
      const finalOffset = offsetRef.current;
      touchId = null;
      axis = 'none';
      resetSwipe();

      if (wasHorizontal) {
        window.setTimeout(() => {
          didSwipeRef.current = false;
        }, 120);
        if (!cancelled) {
          if (finalOffset <= -THRESHOLD) onDeleteRef.current();
          else if (finalOffset >= THRESHOLD) onDuplicateRef.current();
        }
      }
    };

    const onTouchEnd = () => finishTouch(false);
    const onTouchCancel = () => finishTouch(true);

    el.addEventListener('touchstart', onTouchStart, {passive: true});
    el.addEventListener('touchmove', onTouchMove, {passive: false});
    el.addEventListener('touchend', onTouchEnd, {passive: true});
    el.addEventListener('touchcancel', onTouchCancel, {passive: true});
    return () => {
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', onTouchCancel);
    };
  }, [disabled]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || e.pointerType === 'touch') return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const targetEl = e.target as HTMLElement | null;
    if (targetEl?.closest('[data-no-swipe="true"]')) return;
    startRef.current = {x: e.clientX, y: e.clientY, pointerId: e.pointerId};
    axisRef.current = 'none';
    didSwipeRef.current = false;
    crossedThresholdRef.current = 'none';
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') return;
    const start = startRef.current;
    if (!start || disabled) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;

    if (axisRef.current === 'none') {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
        axisRef.current = 'y';
        return;
      }
      if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.2) {
        axisRef.current = 'x';
        didSwipeRef.current = true;
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // ignore if capture is unsupported
        }
      } else {
        return;
      }
    }

    if (axisRef.current !== 'x') return;

    let next = dx;
    if (Math.abs(next) > THRESHOLD) {
      const extra = Math.abs(next) - THRESHOLD;
      next = Math.sign(next) * Math.min(MAX_DRAG, THRESHOLD + extra * 0.35);
    }
    offsetRef.current = next;
    applyVisualOffset(next, true);

    if (next <= -THRESHOLD && crossedThresholdRef.current !== 'left') {
      crossedThresholdRef.current = 'left';
      triggerHaptic('selection');
    } else if (next >= THRESHOLD && crossedThresholdRef.current !== 'right') {
      crossedThresholdRef.current = 'right';
      triggerHaptic('selection');
    } else if (Math.abs(next) < THRESHOLD && crossedThresholdRef.current !== 'none') {
      crossedThresholdRef.current = 'none';
    }
  };

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>, cancelled = false) => {
    if (e.pointerType === 'touch' || !startRef.current) return;
    const wasHorizontal = axisRef.current === 'x';
    const finalOffset = offsetRef.current;
    try {
      if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }
    resetSwipe();

    if (wasHorizontal) {
      window.setTimeout(() => {
        didSwipeRef.current = false;
      }, 90);
      if (!cancelled) {
        if (finalOffset <= -THRESHOLD) onDeleteRef.current();
        else if (finalOffset >= THRESHOLD) onDuplicateRef.current();
      }
    }
  };

  return (
    <div
      ref={rowRef}
      data-swipeable-row="true"
      className={`relative rounded-xl touch-pan-y select-none ${
        allowOverflow ? 'overflow-visible' : 'overflow-hidden'
      }`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={(e) => finishDrag(e, false)}
      onPointerCancel={(e) => finishDrag(e, true)}
      onClickCapture={(e) => {
        if (didSwipeRef.current) {
          e.preventDefault();
          e.stopPropagation();
        }
      }}
    >
      <div
        ref={dupBgRef}
        aria-hidden="true"
        style={{display: 'none'}}
        className="absolute inset-y-0 left-0 right-0 items-center justify-start px-4 transition-colors duration-150 bg-[#EBE5FF] dark:bg-[#2B2058] text-brand-ink dark:text-[#DDD5FE] data-[armed=true]:bg-[#5F5296] data-[armed=true]:text-white"
      >
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
          <Copy className="h-4 w-4" />
          <span ref={dupLabelRef}>Duplicate</span>
        </span>
      </div>
      <div
        ref={delBgRef}
        aria-hidden="true"
        style={{display: 'none'}}
        className="absolute inset-y-0 left-0 right-0 items-center justify-end px-4 transition-colors duration-150 bg-[#FCEEEF] dark:bg-[#3E1A22] text-[#C84050] dark:text-[#F87D8A] data-[armed=true]:bg-[#C84050] data-[armed=true]:text-white"
      >
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
          <span ref={delLabelRef}>Delete</span>
          <Trash2 className="h-4 w-4" />
        </span>
      </div>

      <div ref={contentRef} className="relative z-[1]">
        {children}
      </div>
    </div>
  );
};

export const TransactionsView: React.FC<TransactionsViewProps> = ({
  onOpenQuickEntry,
  onOpenCsvImport,
  initialSearchQuery,
  onConsumedInitialSearch,
}) => {
  const {user} = useFinanceAuth();
  const {currency, dateFormat, togetherSpace, spaceMembers, fxRates} = useFinanceUI();
  const {transactions, accounts, creditCards, categories, categoryGroups} = useFinanceLedger();
  const {privacyMode} = usePrivacyMode();
  const {saveTransaction, deleteTransaction, restoreTransaction} = useFinanceActions();

  const todayISO = getTodayISO();
  const [monthKey, setMonthKey] = useState(getCurrentMonthKey());
  const [dateRangeMode, setDateRangeMode] = useState<DateRangeMode>(() => {
    try {
      const saved = window.localStorage.getItem(RANGE_STORAGE_KEY);
      if (
        saved === 'today' ||
        saved === 'week' ||
        saved === 'month' ||
        saved === 'custom' ||
        saved === 'all'
      ) {
        return saved;
      }
    } catch {
      // ignore storage errors
    }
    return 'month';
  });
  const [customStart, setCustomStart] = useState(() => shiftIsoDate(todayISO, -29));
  const [customEnd, setCustomEnd] = useState(() => todayISO);

  const [density, setDensity] = useState<DensityMode>(() => {
    try {
      const saved = window.localStorage.getItem(DENSITY_STORAGE_KEY);
      if (saved === 'compact' || saved === 'comfortable') return saved;
    } catch {
      // ignore storage errors
    }
    return 'compact';
  });

  const handleSetDensity = (next: DensityMode) => {
    if (next === density) return;
    triggerHaptic('selection');
    setDensity(next);
    try {
      window.localStorage.setItem(DENSITY_STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  };

  const handleSetDateRangeMode = (next: DateRangeMode) => {
    if (next !== dateRangeMode) triggerHaptic('selection');
    setDateRangeMode(next);
    setSelectedDate(null);
    try {
      window.localStorage.setItem(RANGE_STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  };

  const savedFilters = useMemo(() => readSavedTxFilters(), []);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>(() => savedFilters.sortBy ?? 'newest');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>(() => savedFilters.typeFilter ?? 'all');
  const [categoryFilter, setCategoryFilter] = useState<string>(() => savedFilters.categoryFilter ?? 'all');
  const [accountFilter, setAccountFilter] = useState<string>(() => savedFilters.accountFilter ?? 'all');
  const [selectedTags, setSelectedTags] = useState<string[]>(() => savedFilters.selectedTags ?? []);
  const [scopeFilter, setScopeFilter] = useState<ScopeFilter>(() => savedFilters.scopeFilter ?? 'all');
  const [memberFilter, setMemberFilter] = useState<string>(() => savedFilters.memberFilter ?? 'all');
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [collapsedDays, setCollapsedDays] = useState<Record<string, boolean>>({});
  const [openNoteRowKey, setOpenNoteRowKey] = useState<string | null>(null);
  const [openRowMenu, setOpenRowMenu] = useState<{rowKey: string; tx: Transaction} | null>(null);
  const rowMenuAnchorRef = useRef<HTMLButtonElement | null>(null);
  const [visibleLimit, setVisibleLimit] = useState(TX_PAGE_SIZE);
  const [txModalMounted, setTxModalMounted] = useState(false);

  // Persist active filter choices across tab switches within the session
  useEffect(() => {
    try {
      window.sessionStorage.setItem(
        TX_FILTERS_SESSION_KEY,
        JSON.stringify({
          sortBy,
          typeFilter,
          categoryFilter,
          accountFilter,
          selectedTags,
          scopeFilter,
          memberFilter,
        })
      );
    } catch {
      // ignore storage errors
    }
  }, [sortBy, typeFilter, categoryFilter, accountFilter, selectedTags, scopeFilter, memberFilter]);

  // Popovers & mobile sheets
  const [tagsPopoverOpen, setTagsPopoverOpen] = useState(false);
  const [moreFiltersOpen, setMoreFiltersOpen] = useState(false);
  const [showMobileCalendar, setShowMobileCalendar] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);

  // Details/Edit sheet state (always opens Details first when editing is set)
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const tagsBtnRef = useRef<HTMLButtonElement | null>(null);
  const moreFiltersBtnRef = useRef<HTMLButtonElement | null>(null);
  const mobileCalendarBtnRef = useRef<HTMLButtonElement | null>(null);
  const mobileCalendarPanelRef = useRef<HTMLDivElement | null>(null);

  useTriggerOriginAnimation(mobileCalendarPanelRef, showMobileCalendar, {
    mode: 'disclosure',
    triggerRef: mobileCalendarBtnRef,
  });

  useEffect(() => {
    const trimmed = (initialSearchQuery || '').trim();
    if (!trimmed) return;
    setSearchQuery(trimmed);
    setDateRangeMode('all');
    setSelectedDate(null);
    onConsumedInitialSearch?.();
  }, [initialSearchQuery, onConsumedInitialSearch]);

  useEffect(() => {
    setVisibleLimit(TX_PAGE_SIZE);
  }, [
    monthKey,
    dateRangeMode,
    customStart,
    customEnd,
    selectedDate,
    searchQuery,
    typeFilter,
    categoryFilter,
    accountFilter,
    selectedTags,
    scopeFilter,
    memberFilter,
    sortBy,
  ]);

  // Keyboard shortcut: "/" focuses search when not typing in an input
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      e.preventDefault();
      searchInputRef.current?.focus();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const accountMap = useMemo(() => {
    const map = new Map<string, {id: string; name: string; institution: string}>();
    for (const a of accounts) map.set(a.id, {id: a.id, name: a.name, institution: a.institution});
    for (const c of creditCards) {
      map.set(c.id, {id: c.id, name: c.name, institution: c.issuer || 'Credit Card'});
    }
    return map;
  }, [accounts, creditCards]);

  // All unique tags across transactions with counts
  const availableTags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const tx of transactions) {
      for (const raw of tx.tags ?? []) {
        const clean = raw.replace(/^#/, '').trim().toLowerCase();
        if (!clean) continue;
        counts.set(clean, (counts.get(clean) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .map(([tag, count]) => ({tag, count}))
      .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
  }, [transactions]);

  const toggleTagFilter = (rawTag: string) => {
    const clean = rawTag.replace(/^#/, '').trim().toLowerCase();
    if (!clean) return;
    triggerHaptic('selection');
    setSelectedTags((prev) =>
      prev.includes(clean) ? prev.filter((t) => t !== clean) : [...prev, clean]
    );
  };

  const deferredSearchQuery = useDeferredValue(searchQuery);

  const queryTokens = useMemo(
    () =>
      deferredSearchQuery
        .trim()
        .toLowerCase()
        .split(/[\s,]+/)
        .filter(Boolean),
    [deferredSearchQuery]
  );

  const dateHaystackMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const tx of transactions) {
      if (tx.date && !map.has(tx.date)) {
        map.set(tx.date, buildDateSearchHaystack(tx.date));
      }
    }
    return map;
  }, [transactions]);

  // Precompute normalized search haystacks once per ledger/category/account update (O(1) lookup per keystroke)
  const txSearchHaystackMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const t of transactions) {
      const liveCatName = categoryMap.get(t.categoryId)?.name ?? '';
      const fromAcc = t.accountId ? accountMap.get(t.accountId) : undefined;
      const toAcc = t.toAccountId ? accountMap.get(t.toAccountId) : undefined;
      const parts: string[] = [];
      if (t.merchant) parts.push(t.merchant);
      if (t.categoryName) parts.push(t.categoryName);
      if (liveCatName) parts.push(liveCatName);
      if (t.type === 'transfer') parts.push('transfer');
      else if (t.type === 'income') parts.push('income');
      parts.push(dateHaystackMap.get(t.date) ?? t.date);
      if (t.accountName) parts.push(t.accountName);
      if (t.toAccountName) parts.push(t.toAccountName);
      if (fromAcc) {
        parts.push(fromAcc.name);
        if (fromAcc.institution) parts.push(fromAcc.institution);
      }
      if (toAcc) {
        parts.push(toAcc.name);
        if (toAcc.institution) parts.push(toAcc.institution);
      }
      if (t.note) parts.push(t.note);
      if (t.tags && t.tags.length > 0) {
        for (const tag of t.tags) parts.push(`#${tag}`, tag);
      }
      map.set(`${t.scope ?? 'mine'}_${t.id}`, parts.join(' ').toLowerCase());
    }
    return map;
  }, [transactions, categoryMap, accountMap, dateHaystackMap]);

  const weekStartISO = useMemo(() => shiftIsoDate(todayISO, -6), [todayISO]);
  const normalizedCustomStart = customStart <= customEnd ? customStart : customEnd;
  const normalizedCustomEnd = customStart <= customEnd ? customEnd : customStart;

  const matchesNonDateFilters = useMemo(() => {
    return (t: Transaction): boolean => {
      if (scopeFilter === 'mine' && t.scope === 'together') return false;
      if (scopeFilter === 'together' && t.scope !== 'together') return false;
      if (memberFilter !== 'all' && t.ownerId !== memberFilter) return false;
      if (typeFilter !== 'all') {
        if (isBalanceAdjustmentTransaction(t) || t.type !== typeFilter) return false;
      }
      if (categoryFilter !== 'all' && t.categoryId !== categoryFilter) return false;
      if (
        accountFilter !== 'all' &&
        t.accountId !== accountFilter &&
        t.toAccountId !== accountFilter
      ) {
        return false;
      }
      if (selectedTags.length > 0) {
        const txTags = (t.tags ?? []).map((tag) => tag.replace(/^#/, '').trim().toLowerCase());
        const hasMatch = selectedTags.some((tag) => txTags.includes(tag));
        if (!hasMatch) return false;
      }
      if (queryTokens.length > 0) {
        const hay = txSearchHaystackMap.get(`${t.scope ?? 'mine'}_${t.id}`) ?? '';
        for (const token of queryTokens) {
          if (!hay.includes(token)) return false;
        }
      }
      return true;
    };
  }, [
    scopeFilter,
    memberFilter,
    typeFilter,
    categoryFilter,
    accountFilter,
    selectedTags,
    queryTokens,
    txSearchHaystackMap,
  ]);

  const allDatesFiltered = useMemo(
    () => transactions.filter(matchesNonDateFilters),
    [transactions, matchesNonDateFilters]
  );

  const scopedTransactions = useMemo(() => {
    if (dateRangeMode === 'all') return allDatesFiltered;
    if (dateRangeMode === 'today') return allDatesFiltered.filter((t) => t.date === todayISO);
    if (dateRangeMode === 'week') {
      return allDatesFiltered.filter((t) => t.date >= weekStartISO && t.date <= todayISO);
    }
    if (dateRangeMode === 'custom') {
      return allDatesFiltered.filter(
        (t) => t.date >= normalizedCustomStart && t.date <= normalizedCustomEnd
      );
    }
    return allDatesFiltered.filter((t) => t.monthKey === monthKey);
  }, [
    allDatesFiltered,
    dateRangeMode,
    todayISO,
    weekStartISO,
    normalizedCustomStart,
    normalizedCustomEnd,
    monthKey,
  ]);

  const calendarMonthTransactions = useMemo(
    () => allDatesFiltered.filter((t) => t.monthKey === monthKey),
    [allDatesFiltered, monthKey]
  );

  const visibleTransactions = useMemo(() => {
    if (!selectedDate) return scopedTransactions;
    return allDatesFiltered.filter((t) => t.date === selectedDate);
  }, [scopedTransactions, allDatesFiltered, selectedDate]);

  // Summary metrics + previous period trend delta when prior data exists
  const kpis = useMemo(() => {
    let income = 0;
    let expenses = 0;
    for (const tx of visibleTransactions) {
      if (isExcludedFromCashflow(tx)) continue;
      const base = resolveTransactionBaseAmount(tx, currency, fxRates);
      if (tx.type === 'income') income += base;
      else if (tx.type === 'expense') expenses += base;
    }

    let prevExpenses = 0;
    let prevNet = 0;
    let hasPrev = false;
    if (!selectedDate && (dateRangeMode === 'month' || dateRangeMode === 'week')) {
      const prevMonthKey = shiftMonthKey(monthKey, -1);
      const prevWeekStart = shiftIsoDate(weekStartISO, -7);
      const prevWeekEnd = shiftIsoDate(weekStartISO, -1);
      for (const tx of allDatesFiltered) {
        if (isExcludedFromCashflow(tx)) continue;
        const inPrev =
          dateRangeMode === 'month'
            ? tx.monthKey === prevMonthKey
            : tx.date >= prevWeekStart && tx.date <= prevWeekEnd;
        if (!inPrev) continue;
        hasPrev = true;
        const base = resolveTransactionBaseAmount(tx, currency, fxRates);
        if (tx.type === 'income') prevNet += base;
        else if (tx.type === 'expense') {
          prevExpenses += base;
          prevNet -= base;
        }
      }
    }

    const net = income - expenses;
    const expenseDeltaPct =
      hasPrev && prevExpenses > 0 ? ((expenses - prevExpenses) / prevExpenses) * 100 : null;

    return {income, expenses, net, hasPrev, prevNet, expenseDeltaPct};
  }, [
    visibleTransactions,
    allDatesFiltered,
    selectedDate,
    dateRangeMode,
    monthKey,
    weekStartISO,
    fxRates,
    currency,
  ]);

  // Strict chronological sort using O(N) decorate-sort-undecorate (zero Date allocations inside comparator)
  const sortedTransactions = useMemo(() => {
    const isAmtSort = sortBy === 'amount_desc' || sortBy === 'amount_asc';
    const decorated = visibleTransactions.map((tx) => ({
      tx,
      ts: getTxTimestampMs(tx),
      amt: isAmtSort ? resolveTransactionBaseAmount(tx, currency, fxRates) : 0,
    }));
    decorated.sort((a, b) => {
      if (isAmtSort && a.amt !== b.amt) {
        return sortBy === 'amount_desc' ? b.amt - a.amt : a.amt - b.amt;
      }
      if (a.tx.date !== b.tx.date) {
        const cmp = a.tx.date < b.tx.date ? -1 : 1;
        return sortBy === 'oldest' ? cmp : -cmp;
      }
      if (a.ts !== b.ts) {
        return sortBy === 'oldest' ? a.ts - b.ts : b.ts - a.ts;
      }
      return b.tx.id.localeCompare(a.tx.id);
    });
    return decorated.map((item) => item.tx);
  }, [visibleTransactions, sortBy, fxRates, currency]);

  const isAmountSort = sortBy === 'amount_desc' || sortBy === 'amount_asc';

  const paginatedTransactions = useMemo(
    () => sortedTransactions.slice(0, visibleLimit),
    [sortedTransactions, visibleLimit]
  );

  // Compute strict calendar-day totals only for day keys actually shown in paginatedTransactions
  const fullDayTotalsMap = useMemo(() => {
    const visibleDayKeys = new Set<string>();
    for (const tx of paginatedTransactions) {
      visibleDayKeys.add((tx.date || '').slice(0, 10));
    }
    const map = new Map<string, {income: number; expense: number; net: number}>();
    if (visibleDayKeys.size === 0) return map;
    for (const tx of sortedTransactions) {
      const dayKey = (tx.date || '').slice(0, 10);
      if (!visibleDayKeys.has(dayKey)) continue;
      const prev = map.get(dayKey) ?? {income: 0, expense: 0, net: 0};
      if (isExcludedFromCashflow(tx)) {
        if (!map.has(dayKey)) map.set(dayKey, prev);
        continue;
      }
      const base = resolveTransactionBaseAmount(tx, currency, fxRates);
      if (tx.type === 'income') {
        prev.income += base;
        prev.net += base;
      } else if (tx.type === 'expense') {
        prev.expense += base;
        prev.net -= base;
      }
      map.set(dayKey, prev);
    }
    return map;
  }, [paginatedTransactions, sortedTransactions, fxRates, currency]);

  // Strict calendar-day grouping (NEVER split by timestamp)
  const dayGroups = useMemo(() => {
    const groups = new Map<
      string,
      {date: string; items: Transaction[]; income: number; expense: number; net: number}
    >();
    for (const tx of paginatedTransactions) {
      const dayKey = (tx.date || '').slice(0, 10);
      const totals = fullDayTotalsMap.get(dayKey) ?? {income: 0, expense: 0, net: 0};
      const existing = groups.get(dayKey) ?? {
        date: dayKey,
        items: [],
        ...totals,
      };
      existing.items.push(tx);
      groups.set(dayKey, existing);
    }
    return Array.from(groups.values()).sort((a, b) =>
      sortBy === 'oldest' ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date)
    );
  }, [paginatedTransactions, fullDayTotalsMap, sortBy]);

  // Cashflow Calendar Grid
  const calendarData = useMemo(() => {
    const [yStr, mStr] = monthKey.split('-');
    const year = Number(yStr);
    const monthIdx = Number(mStr) - 1;
    const firstDayOfWeek = new Date(year, monthIdx, 1).getDay();
    const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();

    const dailyMap = new Map<string, {income: number; expense: number; net: number; count: number}>();
    for (const tx of calendarMonthTransactions) {
      const dayKey = (tx.date || '').slice(0, 10);
      const cur = dailyMap.get(dayKey) ?? {income: 0, expense: 0, net: 0, count: 0};
      if (!isExcludedFromCashflow(tx)) {
        const base = resolveTransactionBaseAmount(tx, currency, fxRates);
        if (tx.type === 'income') {
          cur.income += base;
          cur.net += base;
        } else if (tx.type === 'expense') {
          cur.expense += base;
          cur.net -= base;
        }
      }
      cur.count += 1;
      dailyMap.set(dayKey, cur);
    }

    const expenseDays = Array.from(dailyMap.values())
      .map((d) => d.expense)
      .filter((v) => v > 0);
    const avgDailyExpense =
      expenseDays.length > 0 ? expenseDays.reduce((s, v) => s + v, 0) / expenseDays.length : 0;

    const cells: (null | {
      day: number;
      iso: string;
      income: number;
      expense: number;
      net: number;
      count: number;
      pace: 'none' | 'under' | 'near' | 'over';
    })[] = [];

    for (let i = 0; i < firstDayOfWeek; i++) cells.push(null);
    for (let day = 1; day <= daysInMonth; day++) {
      const iso = `${monthKey}-${String(day).padStart(2, '0')}`;
      const stats = dailyMap.get(iso) ?? {income: 0, expense: 0, net: 0, count: 0};
      let pace: 'none' | 'under' | 'near' | 'over' = 'none';
      if (stats.expense > 0 && avgDailyExpense > 0) {
        if (stats.expense <= avgDailyExpense * 0.85) pace = 'under';
        else if (stats.expense <= avgDailyExpense * 1.25) pace = 'near';
        else pace = 'over';
      }
      cells.push({day, iso, ...stats, pace});
    }
    // Always pad to 42 slots (6 weeks) so calendar height & Pace Legend never jump across months
    while (cells.length < 42) cells.push(null);
    return {cells, avgDailyExpense};
  }, [monthKey, calendarMonthTransactions, fxRates, currency]);

  const categorySelectGroups = useMemo(
    () =>
      buildGroupedCategorySelectGroups(categories, categoryGroups, {
        allOptionLabel: 'All categories',
        allOptionValue: 'all',
      }),
    [categories, categoryGroups]
  );

  const accountSelectGroups = useMemo(
    () =>
      buildAccountSelectGroups({
        accounts,
        creditCards,
        includeSharedGrouping: false,
        emptyOptionLabel: 'All wallets',
        emptyOptionValue: 'all',
      }),
    [accounts, creditCards]
  );

  const moreFiltersCount =
    (typeFilter !== 'all' ? 1 : 0) +
    (scopeFilter !== 'all' ? 1 : 0) +
    (memberFilter !== 'all' ? 1 : 0) +
    (sortBy !== 'newest' ? 1 : 0);

  const mobileFilterBadgeCount =
    moreFiltersCount +
    (categoryFilter !== 'all' ? 1 : 0) +
    (accountFilter !== 'all' ? 1 : 0) +
    selectedTags.length;

  // Individual removable active filter chips
  const activeFilterChips = useMemo(() => {
    const chips: {id: string; label: string; onClear: () => void}[] = [];
    if (queryTokens.length > 0) {
      chips.push({
        id: 'search',
        label: `"${searchQuery.trim()}"`,
        onClear: () => setSearchQuery(''),
      });
    }
    if (selectedDate) {
      chips.push({
        id: 'date',
        label: formatDayHeading(selectedDate, dateFormat),
        onClear: () => setSelectedDate(null),
      });
    }
    if (categoryFilter !== 'all') {
      chips.push({
        id: 'category',
        label: categoryMap.get(categoryFilter)?.name ?? 'Category',
        onClear: () => setCategoryFilter('all'),
      });
    }
    if (accountFilter !== 'all') {
      chips.push({
        id: 'account',
        label: accountMap.get(accountFilter)?.name ?? 'Wallet',
        onClear: () => setAccountFilter('all'),
      });
    }
    for (const tag of selectedTags) {
      chips.push({
        id: `tag_${tag}`,
        label: `#${tag}`,
        onClear: () => setSelectedTags((prev) => prev.filter((t) => t !== tag)),
      });
    }
    if (typeFilter !== 'all') {
      chips.push({
        id: 'type',
        label:
          typeFilter === 'expense' ? 'Expenses' : typeFilter === 'income' ? 'Income' : 'Transfers',
        onClear: () => setTypeFilter('all'),
      });
    }
    if (scopeFilter !== 'all') {
      chips.push({
        id: 'scope',
        label: scopeFilter === 'mine' ? 'Personal' : togetherSpace?.name ?? 'Shared',
        onClear: () => setScopeFilter('all'),
      });
    }
    if (memberFilter !== 'all') {
      const m = spaceMembers.find((item) => item.uid === memberFilter);
      if (m) {
        chips.push({
          id: 'member',
          label: m.isMe ? `${m.name} (You)` : m.name,
          onClear: () => setMemberFilter('all'),
        });
      }
    }
    if (sortBy !== 'newest') {
      const s = SORT_OPTIONS.find((opt) => opt.id === sortBy);
      if (s) {
        chips.push({
          id: 'sort',
          label: s.label,
          onClear: () => setSortBy('newest'),
        });
      }
    }
    return chips;
  }, [
    queryTokens.length,
    searchQuery,
    selectedDate,
    categoryFilter,
    categoryMap,
    accountFilter,
    accountMap,
    selectedTags,
    typeFilter,
    scopeFilter,
    togetherSpace?.name,
    memberFilter,
    spaceMembers,
    sortBy,
    dateFormat,
  ]);

  const clearAllFilters = () => {
    setSearchQuery('');
    setSortBy('newest');
    setTypeFilter('all');
    setCategoryFilter('all');
    setAccountFilter('all');
    setSelectedTags([]);
    setScopeFilter('all');
    setMemberFilter('all');
    setSelectedDate(null);
    handleSetDateRangeMode('month');
    setMonthKey(getCurrentMonthKey());
  };

  const handleMonthShift = (delta: number) => {
    triggerHaptic('selection');
    setMonthKey((prev) => shiftMonthKey(prev, delta));
    setSelectedDate(null);
  };

  const handleQuickDuplicate = async (tx: Transaction, e?: React.MouseEvent) => {
    e?.stopPropagation();
    triggerHaptic('selection');
    const created = await saveTransaction({
      type: tx.type,
      amount: tx.amount,
      currency: tx.currency ?? currency,
      categoryId: tx.categoryId,
      categoryName: tx.categoryName,
      merchant: tx.merchant,
      note: tx.note,
      date: getTodayISO(),
      time: getCurrentTimeHHMM(),
      accountId: tx.accountId,
      accountName: tx.accountName,
      toAccountId: tx.toAccountId,
      toAccountName: tx.toAccountName,
      toAmount: tx.toAmount,
      toCurrency: tx.toCurrency,
      transferFee: tx.transferFee,
      fee: tx.fee,
      cashback: tx.cashback,
      cashbackAccountId: tx.cashbackAccountId,
      cashbackAccountName: tx.cashbackAccountName,
      tags: tx.tags,
      scope: tx.scope ?? 'mine',
    });
    triggerHaptic('success');
    toast.success(`Duplicated "${tx.merchant}" for today`, {
      duration: 5000,
      ...(created
        ? {
            action: {
              label: 'Undo',
              onClick: () => {
                void deleteTransaction(created).then(() => {
                  toast('Removed duplicate');
                });
              },
            },
          }
        : {}),
    });
  };

  const handleQuickDelete = async (tx: Transaction, e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (user && tx.ownerId !== user.uid) return;
    const deleted = {...tx};
    await deleteTransaction(tx);
    triggerHaptic('warning');
    toast(`Deleted "${deleted.merchant}"`, {
      duration: 7000,
      action: {
        label: 'Undo',
        onClick: () => {
          void restoreTransaction(deleted).then(() => {
            triggerHaptic('success');
            toast.success('Transaction restored');
          });
        },
      },
    });
  };

  const renderCalendarCard = (variant: 'desktop' | 'mobile' = 'desktop') => {
    const currentMonthKey = getCurrentMonthKey();
    const isCurrentMonth = monthKey === currentMonthKey;

    const calendarHeader = (
      <div
        className={`flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 min-h-[32px] ${
          variant === 'desktop' ? 'pb-3' : 'mb-3.5'
        }`}
      >
        <div className="flex items-center gap-1 min-w-0">
          <Tooltip label="Previous month">
            <button
              type="button"
              onClick={() => handleMonthShift(-1)}
              aria-label="Previous calendar month"
              className="flex h-7 w-7 pointer-coarse:h-10 pointer-coarse:w-10 shrink-0 items-center justify-center rounded-full text-[#4E5D6C] dark:text-[#9A9AA3] hover:bg-[#F2F0FE] dark:hover:bg-white/[0.08] hover:text-[#111820] dark:hover:text-[#F4F4F6]"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          </Tooltip>
          <p className="min-w-[126px] sm:min-w-[144px] text-center text-sm sm:text-base font-semibold tracking-[-0.015em] tabular-nums text-[#111820] dark:text-[#F4F4F6] whitespace-nowrap">
            {formatMonthLabel(monthKey)}
          </p>
          <Tooltip label="Next month">
            <button
              type="button"
              onClick={() => handleMonthShift(1)}
              aria-label="Next calendar month"
              className="flex h-7 w-7 pointer-coarse:h-10 pointer-coarse:w-10 shrink-0 items-center justify-center rounded-full text-[#4E5D6C] dark:text-[#9A9AA3] hover:bg-[#F2F0FE] dark:hover:bg-white/[0.08] hover:text-[#111820] dark:hover:text-[#F4F4F6]"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </Tooltip>

          <Tooltip label={selectedDate === todayISO ? 'Show full month' : 'Jump to today'}>
            <button
              type="button"
              onClick={() => {
                triggerHaptic('selection');
                if (!isCurrentMonth) {
                  setMonthKey(currentMonthKey);
                  setDateRangeMode('month');
                  setSelectedDate(null);
                } else {
                  setSelectedDate((prev) => (prev === todayISO ? null : todayISO));
                }
              }}
              className={`ml-0.5 inline-flex h-6 pointer-coarse:min-h-[36px] shrink-0 items-center rounded-full border px-2.5 text-[11px] font-medium whitespace-nowrap ${
                selectedDate === todayISO
                  ? 'border-brand-ink/35 bg-[#F2F0FE] dark:bg-[rgba(155,135,245,0.18)] text-brand-ink'
                  : 'border-black/[0.08] dark:border-white/[0.1] text-[#5B586B] dark:text-[#B4B4BE] hover:bg-[#F2F0FE]/80 dark:hover:bg-white/[0.06] hover:text-brand-ink'
              }`}
            >
              Today
            </button>
          </Tooltip>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {selectedDate && selectedDate !== todayISO ? (
            <button
              type="button"
              onClick={() => setSelectedDate(null)}
              className="inline-flex h-6 pointer-coarse:min-h-[36px] items-center gap-1 rounded-full bg-accent px-2.5 text-[11px] font-semibold text-brand-ink whitespace-nowrap"
            >
              <span>Clear day</span>
              <X className="h-3 w-3" />
            </button>
          ) : calendarData.avgDailyExpense > 0 ? (
            <span
              title={formatCurrency(calendarData.avgDailyExpense, currency, {whole: true, masked: privacyMode})}
              className="text-xs font-medium tabular-nums text-[#6E6C7A] dark:text-[#9A9AA3] whitespace-nowrap"
            >
              Avg{' '}
              <span className="font-semibold text-[#1E1D26] dark:text-[#E5E3F5]">
                <span className="sm:hidden">
                  <MoneyText
                    value={formatCurrency(calendarData.avgDailyExpense, currency, {
                      whole: true,
                      compact: calendarData.avgDailyExpense >= 100_000,
                      masked: privacyMode,
                    })}
                    muteCents={false}
                  />
                </span>
                <span className="hidden sm:inline">
                  <MoneyText
                    value={formatCurrency(calendarData.avgDailyExpense, currency, {
                      whole: true,
                      masked: privacyMode,
                    })}
                    muteCents={false}
                  />
                </span>
              </span>
              /day
            </span>
          ) : null}
        </div>
      </div>
    );

    const calendarBody = (
      <>
        <div className="grid grid-cols-7 gap-1 sm:gap-1.5 text-center mb-2">
          {WEEKDAY_HEADERS.map((d) => (
            <span key={d} className="text-[11px] font-semibold uppercase tracking-wider text-[#738291] dark:text-[#6E7E8F] py-1">
              <span className="sm:hidden">{d.slice(0, 1)}</span>
              <span className="hidden sm:inline">{d}</span>
            </span>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
          {calendarData.cells.map((cell, idx) => {
            if (!cell) {
              return (
                <div
                  key={`empty_${idx}`}
                  className="min-h-[60px] sm:min-h-[72px] lg:min-h-[82px] px-1.5 py-2.5 rounded-2xl"
                />
              );
            }
            const isSelected = selectedDate === cell.iso;
            const isToday = cell.iso === todayISO;
            const hasActivity = cell.count > 0;
            const paceMarkerClass =
              cell.pace === 'under'
                ? 'h-1.5 w-1.5 rounded-full border-[1.5px] border-cf-pos bg-transparent'
                : cell.pace === 'near'
                  ? 'h-1.5 w-1.5 rounded-full bg-cf-warn'
                  : cell.pace === 'over'
                    ? 'h-1.5 w-1.5 rotate-45 rounded-[1px] bg-cf-neg'
                    : 'h-1.5 w-1.5 bg-transparent';
            const cellTitle = hasActivity
              ? `${formatDayHeading(cell.iso)} · Net ${formatCurrency(cell.net, currency, {
                  signed: true,
                  masked: privacyMode,
                })} (${cell.count} ${cell.count === 1 ? 'entry' : 'entries'})`
              : formatDayHeading(cell.iso);

            return (
              <button
                key={cell.iso}
                type="button"
                data-calendar-day-cell={cell.iso}
                title={cellTitle}
                onClick={() => {
                  triggerHaptic('selection');
                  setSelectedDate((prev) => (prev === cell.iso ? null : cell.iso));
                }}
                className={`no-press flex min-h-[60px] sm:min-h-[72px] lg:min-h-[82px] min-w-0 overflow-hidden flex-col items-center justify-between rounded-2xl border px-0.5 sm:px-1 xl:px-1.5 py-2.5 text-center ${
                  isSelected
                    ? 'border-[1.5px] border-brand-ink bg-accent ring-1 ring-brand-ink/30'
                    : isToday
                      ? 'border-[1.5px] border-[#8F83E8] dark:border-[#C4B5FD]/80 bg-[#F4F2FF]/75 dark:bg-[rgba(155,135,245,0.12)]'
                      : 'border-transparent bg-transparent hover:bg-black/[0.03] dark:hover:bg-white/[0.04]'
                }`}
              >
                <span
                  className={`text-[13px] lg:text-sm leading-none font-medium tabular-nums ${
                    isSelected || isToday
                      ? 'text-brand-ink font-semibold'
                      : hasActivity
                        ? 'text-[#1E1D26] dark:text-[#F4F4F6]'
                        : 'text-[#6E6C7A] dark:text-[#8E8E98]'
                  }`}
                >
                  {cell.day}
                </span>

                <div className="flex h-[16px] w-full min-w-0 items-center justify-center overflow-hidden">
                  {hasActivity && cell.net !== 0 ? (
                    <span
                      className={`text-[9.5px] sm:text-[10.5px] xl:text-[11px] font-medium tracking-[-0.025em] tabular-nums whitespace-nowrap leading-none ${
                        cell.net > 0
                          ? 'text-cf-pos'
                          : 'text-[#3B3948] dark:text-[#D4D2E4]'
                      }`}
                    >
                      <MoneyText
                        value={formatCalendarCompact(cell.net, currency, {
                          signed: true,
                          masked: privacyMode,
                        })}
                        muteCents={false}
                      />
                    </span>
                  ) : hasActivity ? (
                    <span className="tabular-nums text-[11px] leading-none text-[#738291] dark:text-[#6E7E8F]">⇄</span>
                  ) : null}
                </div>

                <span className={`shrink-0 ${paceMarkerClass}`} />
              </button>
            );
          })}
        </div>

        {/* Pace Legend */}
        <div className="mt-4 pt-3 border-t border-[#111820]/[0.06] dark:border-white/[0.06] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#738291] dark:text-[#6E7E8F]">
          <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full border-[1.5px] border-cf-pos bg-transparent" /> Under avg
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-cf-warn" /> Near avg
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rotate-45 rounded-[1px] bg-cf-neg" /> Over avg
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="text-[11px] leading-none font-semibold">⇄</span> Transfer
            </span>
          </div>
          <span className="text-[11px] text-[#8E96A4] dark:text-[#6E6E78]">
            <span className="sm:hidden">Tap</span>
            <span className="hidden sm:inline">Click</span> a day to filter
          </span>
        </div>
      </>
    );

    if (variant === 'desktop') {
      return (
        <div data-desktop-cashflow-calendar>
          {calendarHeader}
          <div className="surface-card rounded-[24px] sm:rounded-[28px] p-4 sm:p-5 lg:p-6">
            {calendarBody}
          </div>
        </div>
      );
    }

    return (
      <div className="surface-card rounded-[24px] sm:rounded-[28px] p-4 sm:p-6">
        {calendarHeader}
        {calendarBody}
      </div>
    );
  };

  const renderTransactionRow = (tx: Transaction, showExplicitDate: boolean) => {
    const rowKey = `${tx.scope ?? 'mine'}_${tx.id}`;
    const cat = categoryMap.get(tx.categoryId);
    const fromAcc = tx.accountId ? accountMap.get(tx.accountId) : undefined;
    const toAcc = tx.toAccountId ? accountMap.get(tx.toAccountId) : undefined;
    const displayCategoryName = cat?.name || tx.categoryName;
    const displayAccountName = fromAcc?.name || tx.accountName || '';
    const displayToAccountName = toAcc?.name || tx.toAccountName || '';
    const tone = cat ? CATEGORY_COLOR_META[cat.color] : CATEGORY_COLOR_META.slate;
    const txCurr = tx.currency ?? currency;
    const isTransfer = tx.type === 'transfer';
    const isReconciliation = isBalanceAdjustmentTransaction(tx);
    const isIncome = tx.type === 'income';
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
    const hasNote = Boolean(tx.note && tx.note.trim().length > 0);
    const notePreviewOpen = openNoteRowKey === rowKey;
    const txTags = (tx.tags ?? []).filter(Boolean);
    const visibleTags = txTags.slice(0, 2);
    const overflowTags = Math.max(0, txTags.length - 2);
    const actorName =
      tx.loggedByName || (user && tx.ownerId === user.uid ? 'You' : 'Member');
    const isOwned = !user || tx.ownerId === user.uid;
    const menuOpen = openRowMenu?.rowKey === rowKey;
    const isCompact = density === 'compact';

    return (
      <SwipeableTxRow
        key={rowKey}
        disabled={!isOwned}
        allowOverflow={notePreviewOpen}
        onDuplicate={() => void handleQuickDuplicate(tx)}
        onDelete={() => void handleQuickDelete(tx)}
      >
        <div
          role="button"
          tabIndex={0}
          data-tx-row={tx.id}
          data-tx-density={density}
          onClick={() => {
            setOpenRowMenu(null);
            setEditingTx(tx);
            setTxModalMounted(true);
            setTxModalOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setEditingTx(tx);
              setTxModalMounted(true);
              setTxModalOpen(true);
            }
          }}
          className={`no-press w-full rounded-xl bg-transparent hover:bg-black/[0.03] dark:hover:bg-white/[0.04] active:bg-black/[0.05] dark:active:bg-white/[0.07] cursor-pointer ${
            isCompact ? 'px-2 sm:px-2.5 py-2' : 'px-2 sm:px-2.5 py-3'
          }`}
        >
          <div className="flex items-center justify-between gap-2.5 min-w-0">
            {/* Left: Brand/Category Icon + Merchant + Density-Adaptive Meta */}
            <div className={`flex items-center min-w-0 flex-1 overflow-hidden ${isCompact ? 'gap-2' : 'gap-3'}`}>
              {!isReconciliation && !isTransfer && hasMerchantLogo(tx.merchant) ? (
                <MerchantLogo
                  name={tx.merchant}
                  color={cat?.color ?? 'slate'}
                  size={isCompact ? 'xs' : 'sm'}
                  className={isCompact ? 'h-7 w-7 rounded-lg' : 'h-10 w-10 rounded-xl'}
                  fallbackIcon={cat?.icon ?? 'layers'}
                />
              ) : (
                <div
                  className={`icon-squircle ${
                    isCompact ? 'h-7 w-7 rounded-lg' : 'h-10 w-10 rounded-xl'
                  } flex shrink-0 items-center justify-center ${
                    isReconciliation
                      ? 'bg-[#EFEBFD] dark:bg-[#231B42] text-brand-ink'
                      : isTransfer
                        ? 'bg-[#EBF3FB] dark:bg-[#16293B] text-[#2563A8] dark:text-[#75B4F8]'
                        : isIncome
                          ? 'bg-cf-pos-soft text-cf-pos'
                          : `${tone.bg} ${tone.text}`
                  }`}
                >
                  {isReconciliation ? (
                    <Scale className={isCompact ? 'h-3.5 w-3.5' : 'h-4 w-4'} weight="duotone" />
                  ) : isTransfer ? (
                    <ArrowLeftRight className={isCompact ? 'h-3.5 w-3.5' : 'h-4 w-4'} weight="duotone" />
                  ) : (
                    <CategoryIcon
                      icon={cat?.icon ?? 'layers'}
                      className={isCompact ? 'h-3.5 w-3.5' : 'h-4 w-4'}
                    />
                  )}
                </div>
              )}

              {isCompact ? (
                /* COMPACT MODE: Crisp single-line dense row (merchant gets priority; category & wallet truncate first) */
                <div className="min-w-0 flex-1 flex items-center gap-1.5 overflow-hidden">
                  <p
                    dir="auto"
                    title={tx.merchant}
                    className="truncate min-w-0 shrink-0 max-w-[70%] sm:max-w-[58%] text-[13px] font-medium text-[#111820] dark:text-[#F4F4F6]"
                  >
                    <HighlightText text={tx.merchant} tokens={queryTokens} />
                  </p>
                  {isReconciliation && (
                    <span className="shrink-0 rounded bg-accent px-1.5 py-0.5 text-[9px] font-semibold text-brand-ink">
                      Balance Adj
                    </span>
                  )}
                  <span className="hidden sm:inline truncate min-w-0 flex-1 text-[11px] text-[#738291] dark:text-[#9A9AA3]">
                    {isTransfer ? (
                      tx.merchant.includes('→') ? (
                        <>· Transfer</>
                      ) : (
                        <>
                          · <HighlightText text={displayAccountName || 'Account'} tokens={queryTokens} />
                          {' → '}
                          <HighlightText text={displayToAccountName || 'Account'} tokens={queryTokens} />
                        </>
                      )
                    ) : (
                      <>
                        {displayCategoryName && (
                          <>
                            · <HighlightText text={displayCategoryName} tokens={queryTokens} />
                          </>
                        )}
                        {displayAccountName && (
                          <>
                            {' · '}
                            <HighlightText text={displayAccountName} tokens={queryTokens} />
                          </>
                        )}
                      </>
                    )}
                  </span>
                </div>
              ) : (
                /* COMFORTABLE MODE: Airy 2-line row with tags, wallet pill, cashback & note snippet */
                <div className="min-w-0 flex-1 overflow-hidden">
                  <div className="flex items-center gap-1.5 min-w-0 overflow-hidden">
                    <p
                      dir="auto"
                      title={tx.merchant}
                      className="truncate min-w-0 font-semibold text-sm text-[#111820] dark:text-[#F4F4F6]"
                    >
                      <HighlightText text={tx.merchant} tokens={queryTokens} />
                    </p>

                    {isReconciliation && (
                      <span className="shrink-0 rounded-md bg-accent px-1.5 py-0.5 text-[10px] font-semibold text-brand-ink">
                        Balance Adjustment
                      </span>
                    )}

                    {/* Note Indicator: Portal hover-group tooltip on desktop + tap inline preview */}
                    {hasNote && (
                      <span
                        data-no-swipe="true"
                        className="relative inline-flex shrink-0"
                      >
                        <Tooltip label={tx.note} disabled={notePreviewOpen} side="top">
                          <button
                            type="button"
                            aria-label="Preview note"
                            aria-expanded={notePreviewOpen}
                            data-note-trigger={tx.id}
                            onClick={(e) => {
                              e.stopPropagation();
                              triggerHaptic('selection');
                              setOpenNoteRowKey((prev) => (prev === rowKey ? null : rowKey));
                            }}
                            className={`flex h-5 w-5 items-center justify-center rounded-md ${
                              notePreviewOpen
                                ? 'bg-accent text-brand-ink'
                                : 'text-[#738291] dark:text-[#9A9AA3] hover:bg-[#EFEBFD] hover:text-brand-ink dark:hover:bg-[#231B42]'
                            }`}
                          >
                            <StickyNote className="h-3.5 w-3.5" />
                          </button>
                        </Tooltip>
                      </span>
                    )}

                    {/* Compact inline #tag pills (max 2 visible + +N badge) */}
                    {visibleTags.map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        data-no-swipe="true"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleTagFilter(tag);
                        }}
                        title={`#${tag}`}
                        className={`shrink-0 max-w-[116px] truncate rounded-md px-1.5 py-0.5 text-[10px] font-medium transition ${
                          selectedTags.includes(tag.toLowerCase())
                            ? 'bg-primary text-primary-foreground'
                            : 'bg-[#F1F0F6] dark:bg-[#1B1B20] text-brand-ink hover:bg-accent'
                        }`}
                      >
                        #<HighlightText text={tag} tokens={queryTokens} />
                      </button>
                    ))}
                    {overflowTags > 0 && (
                      <span className="shrink-0 rounded-md bg-[#F1F0F6] dark:bg-[#1B1B20] px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-[#738291] dark:text-[#9A9AA3]">
                        +{overflowTags}
                      </span>
                    )}

                    {txCashback > 0 && (
                      <span className="shrink-0 inline-flex items-center gap-0.5 rounded-md bg-cf-pos-soft px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-cf-pos">
                        <Gift className="h-2.5 w-2.5" />
                        <MoneyText value={`+${formatCurrency(txCashback, txCurr, {masked: privacyMode})}`} />
                      </span>
                    )}
                  </div>

                  {/* Meta Line: Category · Wallet · Space */}
                  <div className="mt-1 flex items-center gap-1.5 min-w-0 overflow-hidden text-[11px] text-[#738291] dark:text-[#9A9AA3]">
                    <span className="truncate">
                      {isTransfer ? (
                        tx.merchant.includes('→') ? (
                          <>
                            Transfer
                            {tx.scope === 'together' && togetherSpace ? ` · ${togetherSpace.name}` : ''}
                          </>
                        ) : (
                          <>
                            <HighlightText text={displayAccountName || 'Account'} tokens={queryTokens} />
                            {' → '}
                            <HighlightText text={displayToAccountName || 'Account'} tokens={queryTokens} />
                          </>
                        )
                      ) : (
                        <>
                          {displayCategoryName && (
                            <HighlightText text={displayCategoryName} tokens={queryTokens} />
                          )}
                          {tx.scope === 'together' && togetherSpace && ` · ${togetherSpace.name}`}
                        </>
                      )}
                    </span>

                    {!isTransfer && displayAccountName && (
                      <>
                        {displayCategoryName && <span aria-hidden="true" className="opacity-50">·</span>}
                        <span
                          title={displayAccountName}
                          className="inline-flex max-w-[130px] items-center gap-1 rounded-md bg-[#F1F0F6] dark:bg-[#1B1B20] px-1.5 py-0.5 text-[10px] font-medium text-[#4E5D6C] dark:text-[#C4C4CC] shrink-0"
                        >
                          <Wallet className="h-2.5 w-2.5 shrink-0 opacity-70" />
                          <span className="truncate">{displayAccountName}</span>
                        </span>
                      </>
                    )}

                    {hasNote && !notePreviewOpen && (
                      <span className="hidden md:inline truncate max-w-[180px] text-[11px] text-[#8E96A4] dark:text-[#787882]">
                        · {tx.note}
                      </span>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Right: Amount + Time + Portaled 3-Dot Action Menu */}
            <div className="flex items-center gap-1.5 shrink-0">
              <div className="text-right">
                <p
                  data-tx-amount
                  data-tx-type={tx.type}
                  className={`${
                    isCompact ? 'text-[13px]' : 'text-sm'
                  } font-medium tabular-nums leading-tight ${
                    isReconciliation
                      ? 'text-[#6E6C7A] dark:text-[#9A9AA3]'
                      : isIncome
                        ? 'text-cf-pos'
                        : 'text-[#1E1D26] dark:text-[#F4F4F6]'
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
                  <div className="mt-0.5 flex items-center justify-end gap-1 text-[10px] tabular-nums text-[#738291] dark:text-[#787882]">
                    {txCurr !== currency && !privacyMode && (
                      <span title={tx.fxRateSource ? `Locked FX (${tx.fxRateSource})` : 'Converted'}>
                        ≈{' '}
                        <MoneyText
                          value={formatCurrency(
                            resolveTransactionBaseAmount(tx, currency, fxRates),
                            currency
                          )}
                        />{' '}
                        ·
                      </span>
                    )}
                    {txFee > 0 && (
                      <span>
                        <MoneyText value={`+${formatCurrency(txFee, txCurr, {masked: privacyMode})}`} />{' '}
                        fee ·
                      </span>
                    )}
                    {spaceMembers.length > 1 && (
                      <span
                        title={actorName}
                        className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[9px] font-semibold ${getAvatarColorClass(actorName)}`}
                      >
                        {getInitials(actorName)}
                      </span>
                    )}
                    <span>
                      {showExplicitDate
                        ? txTimeLabel
                          ? `${formatShortDate(tx.date)} · ${txTimeLabel}`
                          : formatShortDate(tx.date)
                        : txTimeLabel || formatShortDate(tx.date)}
                    </span>
                  </div>
                )}
              </div>

              <div className="relative shrink-0" data-no-swipe="true">
                <button
                  type="button"
                  data-row-menu-btn={tx.id}
                  aria-label={`More actions for ${tx.merchant}`}
                  aria-expanded={menuOpen}
                  aria-haspopup="menu"
                  onClick={(e) => {
                    e.stopPropagation();
                    triggerHaptic('selection');
                    rowMenuAnchorRef.current = e.currentTarget;
                    setOpenRowMenu((prev) =>
                      prev?.rowKey === rowKey ? null : {rowKey, tx}
                    );
                  }}
                  className={`flex items-center justify-center rounded-lg text-[#738291] dark:text-[#9A9AA3] hover:bg-accent hover:text-brand-ink transition ${
                    isCompact ? 'h-6 w-6' : 'h-7 w-7'
                  }`}
                >
                  <MoreVertical className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Lightweight tap-to-preview note card (no long-press required on mobile) */}
          {hasNote && notePreviewOpen && (
            <div
              data-no-swipe="true"
              data-note-preview={tx.id}
              onClick={(e) => e.stopPropagation()}
              className="mt-2 ml-10 flex items-start justify-between gap-2 rounded-xl border border-brand-ink/15 bg-[#F8F7FC] dark:bg-[#0E0E11] px-3 py-2 text-xs text-[#4E5D6C] dark:text-[#CBD5E1]"
            >
              <p className="leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere] min-w-0 flex-1">
                <HighlightText text={tx.note} tokens={queryTokens} />
              </p>
              <button
                type="button"
                aria-label="Close note preview"
                onClick={() => setOpenNoteRowKey(null)}
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-[#738291] hover:bg-black/5 dark:hover:bg-white/10"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      </SwipeableTxRow>
    );
  };

  return (
    <div className="w-full max-w-[1440px] space-y-4">
      {/* Header + Simplified Single-Row Filter Bar Directly Under Title */}
      <div className="space-y-3">
        <div className="flex items-center lg:items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="font-display text-2xl sm:text-3xl font-medium tracking-[-0.02em] text-[#111820] dark:text-[#F1F5F9]">
              Activity
            </h1>
            <p className="mt-0.5 text-xs sm:text-sm text-[#4E5D6C] dark:text-[#9AA8B6]">
              Every expense, income, and transfer in one place
            </p>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Mobile Compact Top-Right Utility Cluster (Search, Calendar, Filters — >= 44x44px) */}
            <div className="flex lg:hidden items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('selection');
                  setMobileSearchOpen((v) => {
                    const next = !v;
                    if (next) {
                      window.setTimeout(() => searchInputRef.current?.focus(), 40);
                    }
                    return next;
                  });
                }}
                aria-label={mobileSearchOpen ? 'Hide search' : 'Search activity'}
                aria-pressed={mobileSearchOpen || Boolean(searchQuery)}
                className={`flex h-11 w-11 items-center justify-center rounded-2xl border transition ${
                  mobileSearchOpen || searchQuery
                    ? 'border-brand-ink/40 bg-accent text-brand-ink dark:bg-[#9B87F5]/[0.16] dark:text-[#D6CBFF] dark:border-[#C4B5FD]/30'
                    : 'border-transparent text-[#4E5D6C] dark:text-[#A99EC9] hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
                }`}
              >
                <Search className="h-[18px] w-[18px]" />
              </button>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('selection');
                  setShowMobileCalendar((v) => !v);
                }}
                aria-label={showMobileCalendar ? 'Hide calendar' : 'Show calendar'}
                aria-pressed={showMobileCalendar}
                className={`flex h-11 w-11 items-center justify-center rounded-2xl border transition ${
                  showMobileCalendar || selectedDate
                    ? 'border-brand-ink/40 bg-accent text-brand-ink dark:bg-[#9B87F5]/[0.16] dark:text-[#D6CBFF] dark:border-[#C4B5FD]/30'
                    : 'border-transparent text-[#4E5D6C] dark:text-[#A99EC9] hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
                }`}
              >
                <CalendarIcon className="h-[18px] w-[18px]" />
              </button>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('selection');
                  setMobileFiltersOpen(true);
                }}
                aria-label="Filter activity"
                className={`relative flex h-11 w-11 items-center justify-center rounded-2xl border transition ${
                  mobileFilterBadgeCount > 0
                    ? 'border-brand-ink/40 bg-accent text-brand-ink dark:bg-[#9B87F5]/[0.16] dark:text-[#D6CBFF] dark:border-[#C4B5FD]/30'
                    : 'border-transparent text-[#4E5D6C] dark:text-[#A99EC9] hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
                }`}
              >
                <SlidersHorizontal className="h-[18px] w-[18px]" />
                {mobileFilterBadgeCount > 0 && (
                  <span
                    aria-hidden="true"
                    className="absolute top-2.5 right-2.5 h-2 w-2 rounded-full bg-brand-ink dark:bg-[#C4B5FD]"
                  />
                )}
              </button>
            </div>

            {/* Desktop Compact | Comfortable Density Toggle */}
            <div
              role="group"
              aria-label="Transaction density"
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
                  className={`no-press min-h-[32px] rounded-xl px-2.5 text-xs font-semibold whitespace-nowrap ${
                    density === opt.id
                      ? 'seg-pill-active'
                      : 'text-[#4E5D6C] dark:text-[#9A9AA3]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Collapsible Mobile Search Input (revealed on Search icon tap) */}
        {(mobileSearchOpen || searchQuery.length > 0) && (
          <div className="lg:hidden relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#738291] dark:text-[#9A9AA3]" />
            <input
              autoFocus
              type="text"
              enterKeyHint="search"
              autoCorrect="off"
              dir="auto"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.stopPropagation();
                  setSearchQuery('');
                  setMobileSearchOpen(false);
                }
              }}
              aria-label="Search merchant or #tag"
              placeholder="Search merchant or #tag"
              className="surface-card w-full min-h-[44px] rounded-2xl pl-9 pr-10 text-base text-[#111820] dark:text-[#F4F4F6] placeholder:text-[#738291] dark:placeholder:text-[#92929D] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
            />
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setMobileSearchOpen(false);
              }}
              aria-label="Close search"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded-full text-[#738291] hover:bg-black/5 dark:hover:bg-white/10"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Full-Width Desktop Single-Row Compact Filter Bar */}
        <div className="hidden lg:flex flex-wrap items-center gap-2">
          {/* 1. Search Input (static width so "/" keyboard focus never shifts neighboring filters) */}
          <div className="relative flex-none w-56">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-[13px] w-[13px] text-[#738291] dark:text-[#9A9AA3]" />
            <input
              ref={searchInputRef}
              type="text"
              enterKeyHint="search"
              autoCorrect="off"
              dir="auto"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape' && searchQuery) {
                  e.stopPropagation();
                  setSearchQuery('');
                }
              }}
              aria-label="Search merchant or #tag"
              placeholder="Search merchant or #tag"
              className="surface-card filter-input-compact w-full min-h-[40px] rounded-xl pl-8 pr-8 text-xs text-[#111820] dark:text-[#F4F4F6] placeholder:text-[#738291] dark:placeholder:text-[#92929D] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  searchInputRef.current?.focus();
                }}
                aria-label="Clear search"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 flex h-7 w-7 lg:h-5 lg:w-5 items-center justify-center rounded-full text-[#738291] hover:bg-black/5 dark:hover:bg-white/10"
              >
                <X className="h-3.5 w-3.5 lg:h-3 lg:w-3" />
              </button>
            ) : (
              <kbd
                aria-hidden="true"
                className="pointer-events-none desktop-kbd-only absolute right-2 top-1/2 -translate-y-1/2 items-center justify-center rounded border border-[#E2E0EC] dark:border-white/[0.12] bg-[#F7F7FA] dark:bg-[#1B1B20] px-1.5 py-0.2 font-mono text-[10px] leading-4 text-[#6E6C7A] dark:text-[#B4B4BE]"
              >
                /
              </kbd>
            )}
          </div>

          {/* 2. Period Dropdown (This month / Today / 7 Days / Custom / All) */}
          <SelectDropdown
            variant="toolbar"
            ariaLabel="Date range"
            value={dateRangeMode}
            onChange={(val) => handleSetDateRangeMode(val as DateRangeMode)}
            active={dateRangeMode !== 'month'}
            menuMinWidth={165}
            options={PERIOD_OPTIONS}
            className="text-xs"
          />

          {/* Compact inline month nav on Mobile only (Desktop navigates via Cashflow Calendar header) */}
          {dateRangeMode === 'month' && (
            <div className="lg:hidden inline-flex items-center gap-1.5 rounded-xl px-1 h-8 hover:bg-[#F2F0FE]/60 dark:hover:bg-white/[0.04] transition-colors">
              <button
                type="button"
                onClick={() => handleMonthShift(-1)}
                aria-label="Previous month"
                className="flex h-6 w-6 items-center justify-center rounded-md text-[#4E5D6C] dark:text-[#9AA8B6] hover:bg-[#F2F0FE] dark:hover:bg-white/[0.08] transition"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <span className="text-xs font-semibold tabular-nums text-[#111820] dark:text-[#F1F5F9] whitespace-nowrap">
                {formatMonthLabel(monthKey, true)}
              </span>
              <button
                type="button"
                onClick={() => handleMonthShift(1)}
                aria-label="Next month"
                className="flex h-6 w-6 items-center justify-center rounded-md text-[#4E5D6C] dark:text-[#9AA8B6] hover:bg-[#F2F0FE] dark:hover:bg-white/[0.08] transition"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Desktop 3-6 Inline Compact Micro-Filters */}
          <div className="hidden lg:flex items-center gap-1.5">
            {/* 3. All categories (2-level grouped) */}
            <SelectDropdown
              variant="toolbar"
              ariaLabel="Filter by category"
              value={categoryFilter}
              onChange={setCategoryFilter}
              active={categoryFilter !== 'all'}
              menuMinWidth={230}
              searchable
              searchPlaceholder="Search categories…"
              groups={categorySelectGroups}
              className="text-xs max-w-[170px]"
            />

            {/* 4. All wallets (with bank logos) */}
            <SelectDropdown
              variant="toolbar"
              ariaLabel="Filter by wallet"
              value={accountFilter}
              onChange={setAccountFilter}
              active={accountFilter !== 'all'}
              menuMinWidth={240}
              searchable
              searchPlaceholder="Search wallets or cards…"
              groups={accountSelectGroups}
              className="text-xs max-w-[170px]"
            />

            {/* 5. #Tags Multi-Select Popover */}
            <button
              ref={tagsBtnRef}
              type="button"
              onClick={() => {
                triggerHaptic('selection');
                setTagsPopoverOpen((v) => !v);
              }}
              aria-expanded={tagsPopoverOpen}
              data-active={selectedTags.length > 0 ? 'true' : undefined}
              className={`filter-pill-compact inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-2.5 text-xs font-medium transition whitespace-nowrap ${
                selectedTags.length > 0 || tagsPopoverOpen
                  ? 'border-brand-ink/25 bg-[#F2F0FE] dark:bg-[rgba(155,135,245,0.16)] text-brand-ink'
                  : 'border-transparent bg-transparent text-[#3B3948] dark:text-[#C4C4CC] hover:bg-[#F2F0FE]/75 dark:hover:bg-white/[0.06] hover:text-[#111820] dark:hover:text-[#F4F4F6]'
              }`}
            >
              <Hash className="h-3.5 w-3.5" />
              <span>
                {selectedTags.length === 0
                  ? 'Tags'
                  : selectedTags.length === 1
                    ? `#${selectedTags[0]}`
                    : `${selectedTags.length} tags`}
              </span>
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform duration-150 ${
                  tagsPopoverOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {/* 6. More Filters Popover (Type, Space, Member, Sort, Import CSV) */}
            <button
              ref={moreFiltersBtnRef}
              type="button"
              onClick={() => {
                triggerHaptic('selection');
                setMoreFiltersOpen((v) => !v);
              }}
              aria-expanded={moreFiltersOpen}
              data-active={moreFiltersCount > 0 ? 'true' : undefined}
              className={`filter-pill-compact inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-2.5 text-xs font-medium transition whitespace-nowrap ${
                moreFiltersCount > 0 || moreFiltersOpen
                  ? 'border-brand-ink/25 bg-[#F2F0FE] dark:bg-[rgba(155,135,245,0.16)] text-brand-ink'
                  : 'border-transparent bg-transparent text-[#3B3948] dark:text-[#C4C4CC] hover:bg-[#F2F0FE]/75 dark:hover:bg-white/[0.06] hover:text-[#111820] dark:hover:text-[#F4F4F6]'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>More filters</span>
              {moreFiltersCount > 0 && (
                <span className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold tabular-nums text-primary-foreground">
                  {moreFiltersCount}
                </span>
              )}
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform duration-150 ${
                  moreFiltersOpen ? 'rotate-180' : ''
                }`}
              />
            </button>
          </div>

          <span className="hidden lg:inline ml-auto text-xs font-medium tabular-nums text-[#738291] dark:text-[#8A99A8] whitespace-nowrap">
            {visibleTransactions.length}{' '}
            {visibleTransactions.length === 1 ? 'entry' : 'entries'}
          </span>

          {/* Mobile Calendar + Filters Triggers */}
          <div className="lg:hidden flex items-center gap-1.5 ml-auto">
            <button
              ref={mobileCalendarBtnRef}
              type="button"
              onClick={() => {
                triggerHaptic('selection');
                setShowMobileCalendar((v) => !v);
              }}
              aria-label={showMobileCalendar ? 'Hide calendar' : 'Show calendar'}
              aria-pressed={showMobileCalendar}
              className={`flex h-10 w-10 items-center justify-center rounded-xl border transition ${
                showMobileCalendar || selectedDate
                  ? 'border-brand-ink bg-accent text-brand-ink'
                  : 'border-[#E2E0EC] dark:border-[#26262C] bg-white dark:bg-[#141417] text-[#4E5D6C] dark:text-[#A99EC9]'
              }`}
            >
              <CalendarIcon className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                triggerHaptic('selection');
                setMobileFiltersOpen(true);
              }}
              aria-label="Filters"
              className={`relative inline-flex h-10 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition ${
                mobileFilterBadgeCount > 0
                  ? 'border-brand-ink bg-accent text-brand-ink'
                  : 'border-[#E2E0EC] dark:border-[#26262C] bg-white dark:bg-[#141417] text-[#4E5D6C] dark:text-[#A99EC9]'
              }`}
            >
              <SlidersHorizontal className="h-4 w-4" />
              <span>Filters</span>
              {mobileFilterBadgeCount > 0 && (
                <span className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold tabular-nums text-primary-foreground">
                  {mobileFilterBadgeCount}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Full-Width Custom Date Inputs when Custom period is chosen */}
        {dateRangeMode === 'custom' && (
          <div className="flex flex-col sm:flex-row sm:items-center gap-2">
            <input
              type="date"
              aria-label="Start date"
              value={customStart}
              onChange={(e) => setCustomStart(e.target.value)}
              className="surface-card min-h-[40px] rounded-xl px-3 text-xs font-medium tabular-nums text-[#111820] dark:text-[#F1F5F9] focus:border-brand-ink focus:outline-none"
            />
            <span className="text-xs text-[#738291] dark:text-[#8A99A8] hidden sm:inline">to</span>
            <input
              type="date"
              aria-label="End date"
              value={customEnd}
              onChange={(e) => setCustomEnd(e.target.value)}
              className="surface-card min-h-[40px] rounded-xl px-3 text-xs font-medium tabular-nums text-[#111820] dark:text-[#F1F5F9] focus:border-brand-ink focus:outline-none"
            />
          </div>
        )}

        {/* Active Filter Chips with 1-Tap Clear */}
        {activeFilterChips.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {activeFilterChips.map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={() => {
                  triggerHaptic('selection');
                  chip.onClear();
                }}
                className="inline-flex min-h-[28px] items-center gap-1 rounded-full bg-accent px-2.5 text-[11px] font-semibold text-brand-ink hover:opacity-85 transition"
              >
                <span className="truncate max-w-[160px]">{chip.label}</span>
                <X className="h-3 w-3 shrink-0" />
              </button>
            ))}
            <button
              type="button"
              onClick={clearAllFilters}
              className="inline-flex min-h-[28px] items-center gap-1 rounded-full px-2 text-[11px] font-medium text-[#738291] hover:text-brand-ink transition"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Clear all</span>
            </button>
          </div>
        )}
      </div>

      {/* Main Desktop Two-Column Split Starting Directly Below Micro-Filter Bar (stacks cleanly below xl so 1024px never crushes) */}
      <div
        data-activity-split
        className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.08fr)_minmax(480px,1fr)] 2xl:grid-cols-[minmax(0,1.05fr)_minmax(540px,1fr)] gap-5 xl:gap-8 items-start"
      >
        {/* Left Column: Summary Metric Strip + Borderless Ledger */}
        <div className="space-y-4 min-w-0 [overflow-anchor:auto]">
          {/* Clean Single-Row 3-Column Metric Strip */}
          <div className="space-y-1 border-b border-[#ECEBF5] dark:border-white/[0.08] pb-3.5 pt-0.5">
            <div className="grid grid-cols-3 gap-x-2.5 sm:gap-x-4 xl:gap-x-5 items-end min-w-0">
              <div className="min-w-0">
                <p
                  title="Net Cash Flow"
                  className="text-[10px] font-semibold uppercase tracking-wider text-[#6E6C7A] dark:text-[#8E8E98] truncate"
                >
                  <span className="sm:hidden">Net</span>
                  <span className="hidden sm:inline">Net Cash Flow</span>
                </p>
                <p
                  data-activity-kpi-amount="net"
                  title={formatCurrency(kpis.net, currency, {signed: true, masked: privacyMode})}
                  className={`mt-1 text-sm xl:text-base min-[1400px]:text-[19px] font-semibold tracking-[-0.025em] tabular-nums whitespace-nowrap ${
                    kpis.net >= 0
                      ? 'text-cf-pos'
                      : 'text-[#1E1D26] dark:text-[#F4F4F6]'
                  }`}
                >
                  <span className="sm:hidden">
                    <MoneyText
                      value={formatCurrency(kpis.net, currency, {
                        signed: true,
                        compact: Math.abs(kpis.net) >= 10_000,
                        masked: privacyMode,
                      })}
                    />
                  </span>
                  <span className="hidden sm:inline xl:hidden">
                    <MoneyText
                      value={formatCurrency(kpis.net, currency, {
                        signed: true,
                        compact: Math.abs(kpis.net) >= 100_000,
                        masked: privacyMode,
                      })}
                    />
                  </span>
                  <span className="hidden xl:inline">
                    <MoneyText
                      value={formatCurrency(kpis.net, currency, {
                        signed: true,
                        compact: Math.abs(kpis.net) >= 100_000_000,
                        masked: privacyMode,
                      })}
                    />
                  </span>
                </p>
              </div>

              <div className="min-w-0">
                <p
                  title="Income"
                  className="text-[10px] font-semibold uppercase tracking-wider text-[#6E6C7A] dark:text-[#8E8E98] truncate"
                >
                  <span className="sm:hidden">In</span>
                  <span className="hidden sm:inline">Income</span>
                </p>
                <p
                  data-activity-kpi-amount="income"
                  title={formatCurrency(kpis.income, currency, {masked: privacyMode})}
                  className="mt-1 text-sm xl:text-base min-[1400px]:text-[19px] font-semibold tracking-[-0.025em] tabular-nums text-cf-pos whitespace-nowrap"
                >
                  <span className="sm:hidden">
                    <MoneyText
                      value={formatCurrency(kpis.income, currency, {
                        compact: Math.abs(kpis.income) >= 10_000,
                        masked: privacyMode,
                      })}
                    />
                  </span>
                  <span className="hidden sm:inline xl:hidden">
                    <MoneyText
                      value={formatCurrency(kpis.income, currency, {
                        compact: Math.abs(kpis.income) >= 100_000,
                        masked: privacyMode,
                      })}
                    />
                  </span>
                  <span className="hidden xl:inline">
                    <MoneyText
                      value={formatCurrency(kpis.income, currency, {
                        compact: Math.abs(kpis.income) >= 100_000_000,
                        masked: privacyMode,
                      })}
                    />
                  </span>
                </p>
              </div>

              <div className="min-w-0">
                <div className="flex items-center gap-1.5 min-w-0">
                  <p
                    title="Expenses"
                    className="text-[10px] font-semibold uppercase tracking-wider text-[#6E6C7A] dark:text-[#8E8E98] whitespace-nowrap"
                  >
                    <span className="sm:hidden">Out</span>
                    <span className="hidden sm:inline">Expenses</span>
                  </p>
                  {kpis.expenseDeltaPct !== null && !privacyMode && (
                    <span
                      className={`hidden 2xl:inline-flex items-center rounded-full px-1.5 py-0.2 text-[10px] font-medium tabular-nums whitespace-nowrap ${
                        kpis.expenseDeltaPct <= 0
                          ? 'bg-cf-pos-soft text-cf-pos'
                          : 'bg-cf-neg-soft text-cf-neg'
                      }`}
                    >
                      {kpis.expenseDeltaPct <= 0 ? '↘ ' : '↗ '}
                      {kpis.expenseDeltaPct > 0 ? '+' : ''}
                      {Math.round(kpis.expenseDeltaPct)}%
                    </span>
                  )}
                </div>
                <p
                  data-activity-out-total
                  data-activity-kpi-amount="expenses"
                  title={formatCurrency(kpis.expenses, currency, {masked: privacyMode})}
                  className="mt-1 text-sm xl:text-base min-[1400px]:text-[19px] font-semibold tracking-[-0.025em] tabular-nums text-[#1E1D26] dark:text-[#F4F4F6] whitespace-nowrap"
                >
                  <span className="sm:hidden">
                    <MoneyText
                      value={formatCurrency(kpis.expenses, currency, {
                        compact: Math.abs(kpis.expenses) >= 10_000,
                        masked: privacyMode,
                      })}
                    />
                  </span>
                  <span className="hidden sm:inline xl:hidden">
                    <MoneyText
                      value={formatCurrency(kpis.expenses, currency, {
                        compact: Math.abs(kpis.expenses) >= 100_000,
                        masked: privacyMode,
                      })}
                    />
                  </span>
                  <span className="hidden xl:inline">
                    <MoneyText
                      value={formatCurrency(kpis.expenses, currency, {
                        compact: Math.abs(kpis.expenses) >= 100_000_000,
                        masked: privacyMode,
                      })}
                    />
                  </span>
                </p>
              </div>
            </div>
            <p className="lg:hidden text-[11px] font-medium tabular-nums text-[#738291] dark:text-[#8A99A8]">
              {visibleTransactions.length}{' '}
              {visibleTransactions.length === 1 ? 'entry' : 'entries'}
            </p>
          </div>

          {/* Mobile Collapsible Calendar */}
          {showMobileCalendar && (
            <div ref={mobileCalendarPanelRef} className="lg:hidden">
              {renderCalendarCard('mobile')}
            </div>
          )}

          {sortedTransactions.length === 0 ? (
            <div className="surface-card rounded-[24px] p-8 text-center">
              <div className="icon-squircle mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-accent text-brand-ink">
                <Search className="h-5 w-5" />
              </div>
              <p className="mt-3 text-sm font-semibold text-[#111820] dark:text-[#F1F5F9]">
                {activeFilterChips.length > 0
                  ? 'No transactions match your filters'
                  : dateRangeMode === 'today'
                    ? 'No transactions logged today yet'
                    : dateRangeMode === 'week'
                      ? 'No transactions in the last 7 days'
                      : `No transactions in ${formatMonthLabel(monthKey)}`}
              </p>
              <p className="mt-1 text-xs text-[#4E5D6C] dark:text-[#9AA8B6]">
                {activeFilterChips.length > 0
                  ? 'Clear a filter chip or switch to All Dates to widen your view.'
                  : 'Add an expense, income, or transfer to populate your feed.'}
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                {activeFilterChips.length > 0 && (
                  <button
                    type="button"
                    onClick={clearAllFilters}
                    className="surface-card inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold text-[#111820] dark:text-[#F1F5F9]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Reset filters
                  </button>
                )}
                {dateRangeMode !== 'all' && allDatesFiltered.length > 0 && (
                  <button
                    type="button"
                    onClick={() => handleSetDateRangeMode('all')}
                    className="surface-card inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold text-brand-ink"
                  >
                    Show all dates ({allDatesFiltered.length})
                  </button>
                )}
                <button
                  type="button"
                  onClick={onOpenQuickEntry}
                  className="btn-primary inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold"
                >
                  <Plus className="h-3.5 w-3.5" />
                  New Entry
                </button>
              </div>
            </div>
          ) : isAmountSort ? (
            <div className="bg-transparent">
              <div className="flex items-center justify-between gap-2 px-2 pb-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#6E6C7A] dark:text-[#9A9AA3]">
                  <ArrowUpDown className="h-3.5 w-3.5 text-brand-ink" />
                  {sortBy === 'amount_desc' ? 'Highest Amount First' : 'Lowest Amount First'}
                </span>
                <span className="text-[11px] font-medium tabular-nums text-[#8E96A4] dark:text-[#787882]">
                  {sortedTransactions.length}{' '}
                  {sortedTransactions.length === 1 ? 'item' : 'items'}
                </span>
              </div>
              <div className="space-y-0.5">
                {paginatedTransactions.map((tx) => renderTransactionRow(tx, true))}
              </div>
            </div>
          ) : (
            <div className="bg-transparent">
              {dayGroups.map((group) => {
                const isCollapsed = Boolean(collapsedDays[group.date]);
                const relHeading = formatRelativeDate(group.date);
                const isRelTodayOrYesterday = relHeading === 'Today' || relHeading === 'Yesterday';
                const dayHeaderLabel = isRelTodayOrYesterday
                  ? relHeading.toUpperCase()
                  : formatDayHeading(group.date).toUpperCase();
                const showDaySubtotal = group.items.length >= 2;

                return (
                  <section
                    key={group.date}
                    data-day-group={group.date}
                    className="bg-transparent mt-4 first:mt-0"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic('selection');
                        setCollapsedDays((prev) => ({...prev, [group.date]: !prev[group.date]}));
                      }}
                      aria-expanded={!isCollapsed}
                      className="no-press group mb-1 flex w-full items-center justify-between gap-2.5 rounded-xl px-2 sm:px-2.5 py-1 text-left transition-colors hover:bg-black/[0.025] dark:hover:bg-white/[0.03]"
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <ChevronDown
                          className={`h-3 w-3 shrink-0 text-[#8E96A4] dark:text-[#6E6E78] opacity-45 group-hover:opacity-100 group-hover:text-[#5B586B] dark:group-hover:text-[#B4B4BE] transition-[transform,opacity,color] duration-150 ${
                            isCollapsed ? '-rotate-90' : ''
                          }`}
                        />
                        <span className="text-[11px] font-semibold tracking-wider text-[#6E6C7A] dark:text-[#9A9AA3]">
                          {dayHeaderLabel}
                        </span>
                        {isRelTodayOrYesterday && (
                          <span className="text-[11px] font-medium text-[#8E96A4] dark:text-[#787882] truncate">
                            · {formatDayHeading(group.date)}
                          </span>
                        )}
                        {isCollapsed && (
                          <span className="text-[11px] tabular-nums text-[#8E96A4] dark:text-[#787882]">
                            · {group.items.length}
                          </span>
                        )}
                      </div>

                      {showDaySubtotal && (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <div className="flex items-center gap-2.5">
                            {group.expense > 0 && (
                              <span className="text-xs font-medium tabular-nums text-[#6E6C7A] dark:text-[#C4B5FD]">
                                <MoneyText
                                  value={`−${formatCurrency(group.expense, currency, {
                                    compact: group.expense >= 100_000,
                                    masked: privacyMode,
                                  })}`}
                                />
                              </span>
                            )}
                            {group.income > 0 && (
                              <span className="text-xs font-medium tabular-nums text-cf-pos">
                                <MoneyText
                                  value={`+${formatCurrency(group.income, currency, {
                                    compact: group.income >= 100_000,
                                    masked: privacyMode,
                                  })}`}
                                />
                              </span>
                            )}
                            {group.expense === 0 && group.income === 0 && (
                              <span className="text-xs font-medium text-[#6E6C7A] dark:text-[#9A9AA3]">
                                Transfer
                              </span>
                            )}
                          </div>
                          <span
                            aria-hidden="true"
                            className={`shrink-0 ${density === 'comfortable' ? 'w-7' : 'w-6'}`}
                          />
                        </div>
                      )}
                    </button>

                    {!isCollapsed && (
                      <div className="space-y-0.5">
                        {group.items.map((tx) => renderTransactionRow(tx, false))}
                      </div>
                    )}
                  </section>
                );
              })}
            </div>
          )}

          {sortedTransactions.length > paginatedTransactions.length && (
            <div className="surface-card rounded-2xl px-4 py-3 flex items-center justify-between gap-2 [overflow-anchor:none]">
              <span className="text-xs tabular-nums text-[#738291] dark:text-[#6E7E8F]">
                Showing {paginatedTransactions.length} of {sortedTransactions.length}
              </span>
              <button
                type="button"
                onClick={() => setVisibleLimit((prev) => prev + TX_PAGE_SIZE)}
                className="btn-primary inline-flex min-h-[36px] items-center justify-center rounded-xl px-4 text-xs font-semibold"
              >
                Show {Math.min(TX_PAGE_SIZE, sortedTransactions.length - paginatedTransactions.length)}{' '}
                more
              </button>
            </div>
          )}
        </div>

        {/* Desktop Cashflow Calendar (stacks cleanly below ledger at 1024px; sticky side-by-side at xl+) */}
        <div className="hidden lg:block xl:sticky xl:top-6 min-w-0">{renderCalendarCard('desktop')}</div>
      </div>

      {/* Desktop #Tags Multi-Select Popover */}
      <FloatingPopover
        open={tagsPopoverOpen}
        anchorRef={tagsBtnRef}
        onClose={() => setTagsPopoverOpen(false)}
        align="left"
        minWidth={230}
        maxWidth={290}
        className="p-2.5 space-y-2"
      >
        <div className="flex items-center justify-between px-1">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#738291]">
            Filter by #Tags
          </span>
          {selectedTags.length > 0 && (
            <button
              type="button"
              onClick={() => setSelectedTags([])}
              className="text-[11px] font-semibold text-brand-ink hover:underline"
            >
              Clear
            </button>
          )}
        </div>
        {availableTags.length === 0 ? (
          <p className="px-2 py-4 text-center text-xs text-[#738291]">
            No #tags logged yet. Add tags like #coffee or #commute in New Entry.
          </p>
        ) : (
          <div className="max-h-56 overflow-y-auto overscroll-contain space-y-0.5 pr-0.5">
            {availableTags.map(({tag, count}) => {
              const checked = selectedTags.includes(tag);
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => toggleTagFilter(tag)}
                  className={`w-full flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-medium transition ${
                    checked
                      ? 'bg-accent text-brand-ink font-semibold'
                      : 'text-[#111820] dark:text-[#F1F5F9] hover:bg-[#F7F6FC] dark:hover:bg-[#1C1C21]'
                  }`}
                >
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <span
                      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                        checked
                          ? 'border-brand-ink bg-primary text-primary-foreground'
                          : 'border-[#C5C0DA] dark:border-[#383354]'
                      }`}
                    >
                      {checked && <Check className="h-3 w-3" weight="bold" />}
                    </span>
                    <span className="truncate">#{tag}</span>
                  </span>
                  <span className="text-[11px] tabular-nums text-[#738291]">{count}</span>
                </button>
              );
            })}
          </div>
        )}
      </FloatingPopover>

      {/* Desktop More Filters Popover */}
      <FloatingPopover
        open={moreFiltersOpen}
        anchorRef={moreFiltersBtnRef}
        onClose={() => setMoreFiltersOpen(false)}
        align="right"
        minWidth={280}
        maxWidth={320}
        className="p-3.5 space-y-3.5"
      >
        <div>
          <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#738291] mb-1.5">
            Transaction Type
          </span>
          <div className="grid grid-cols-4 gap-1 rounded-xl surface-recessed p-1">
            {(
              [
                {id: 'all', label: 'All'},
                {id: 'expense', label: 'Expense'},
                {id: 'income', label: 'Income'},
                {id: 'transfer', label: 'Transfer'},
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTypeFilter(opt.id)}
                className={`min-h-[30px] rounded-lg text-[11px] font-semibold transition ${
                  typeFilter === opt.id
                    ? 'seg-pill-active'
                    : 'text-[#4E5D6C] dark:text-[#9AA8B6]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <SpaceDropdown
          mode="filter"
          value={scopeFilter}
          onChange={setScopeFilter}
          variant="compact"
          align="match"
          ariaLabel="Filter by space"
          className="w-full"
        />

        {spaceMembers.length > 1 && (
          <div>
            <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#738291] mb-1.5">
              Member
            </span>
            <SelectDropdown
              variant="compact"
              ariaLabel="Filter by member"
              value={memberFilter}
              onChange={setMemberFilter}
              align="match"
              options={[
                {value: 'all', label: 'All Members'},
                ...spaceMembers.map((m) => ({
                  value: m.uid,
                  label: m.isMe ? `${m.name} (You)` : m.name,
                })),
              ]}
              className="w-full"
            />
          </div>
        )}

        <div>
          <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#738291] mb-1.5">
            Sort Order
          </span>
          <SelectDropdown
            variant="compact"
            ariaLabel="Sort order"
            value={sortBy}
            onChange={(val) => setSortBy(val as SortOption)}
            align="match"
            options={SORT_OPTIONS.map((opt) => ({value: opt.id, label: opt.label}))}
            className="w-full"
          />
        </div>

        {onOpenCsvImport && (
          <div className="pt-2 border-t border-[#15102A]/[0.06] dark:border-white/[0.06]">
            <button
              type="button"
              onClick={() => {
                setMoreFiltersOpen(false);
                onOpenCsvImport();
              }}
              className="w-full inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-xl border border-[#E2E0EC] dark:border-[#26262C] bg-[#F8F7FC] dark:bg-[#0E0E11] px-3 text-xs font-semibold text-[#111820] dark:text-[#F1F5F9] hover:border-brand-ink/40 transition"
            >
              <Upload className="h-3.5 w-3.5 text-brand-ink" />
              <span>Import CSV</span>
            </button>
          </div>
        )}
      </FloatingPopover>

      {/* Mobile Filters Bottom Sheet */}
      <SheetModal
        open={mobileFiltersOpen}
        onClose={() => setMobileFiltersOpen(false)}
        title="Filter Activity"
        subtitle="Narrow by category, wallet, #tags, space, or sort order"
        footer={
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                clearAllFilters();
                setMobileFiltersOpen(false);
              }}
              className="min-h-[44px] rounded-2xl border border-[#E2E0EC] dark:border-[#26262C] px-4 text-sm font-medium text-[#4E5D6C] dark:text-[#9AA8B6]"
            >
              Reset
            </button>
            <button
              type="button"
              onClick={() => setMobileFiltersOpen(false)}
              className="btn-primary flex-1 min-h-[44px] rounded-2xl px-5 text-sm font-semibold"
            >
              Show {visibleTransactions.length}{' '}
              {visibleTransactions.length === 1 ? 'entry' : 'entries'}
            </button>
          </div>
        }
      >
        {mobileFiltersOpen && (
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
              Date Range
            </label>
            <div className="flex items-center gap-2">
              <div className="flex-1 min-w-0">
                <SelectDropdown
                  ariaLabel="Date range"
                  value={dateRangeMode}
                  onChange={(val) => {
                    setDateRangeMode(val as DateRangeMode);
                    setSelectedDate(null);
                  }}
                  options={PERIOD_OPTIONS}
                />
              </div>
              {dateRangeMode === 'month' && (
                <div className="surface-card inline-flex min-h-[44px] items-center gap-0.5 rounded-2xl px-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setMonthKey((m) => shiftMonthKey(m, -1));
                      setSelectedDate(null);
                    }}
                    aria-label="Previous month"
                    className="flex h-8 w-8 items-center justify-center rounded-xl text-[#4E5D6C] dark:text-[#9AA8B6]"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <span className="px-1 text-xs font-semibold tabular-nums text-[#111820] dark:text-[#F4F4F6] whitespace-nowrap">
                    {formatMonthLabel(monthKey)}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setMonthKey((m) => shiftMonthKey(m, 1));
                      setSelectedDate(null);
                    }}
                    aria-label="Next month"
                    className="flex h-8 w-8 items-center justify-center rounded-xl text-[#4E5D6C] dark:text-[#9AA8B6]"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
              Transaction Type
            </label>
            <div className="grid grid-cols-4 gap-1 rounded-2xl surface-recessed p-1">
              {(
                [
                  {id: 'all', label: 'All'},
                  {id: 'expense', label: 'Expense'},
                  {id: 'income', label: 'Income'},
                  {id: 'transfer', label: 'Transfer'},
                ] as const
              ).map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setTypeFilter(chip.id)}
                  className={`min-h-[36px] rounded-xl text-xs font-semibold transition ${
                    typeFilter === chip.id
                      ? 'seg-pill-active'
                      : 'text-[#4E5D6C] dark:text-[#9AA8B6]'
                  }`}
                >
                  {chip.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
              Row Density
            </label>
            <div className="grid grid-cols-2 gap-1 rounded-2xl surface-recessed p-1">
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
                  className={`min-h-[36px] rounded-xl text-xs font-semibold transition ${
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

          <div>
            <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
              Category
            </label>
            <SelectDropdown
              ariaLabel="Filter by category"
              value={categoryFilter}
              onChange={setCategoryFilter}
              searchable
              searchPlaceholder="Search categories…"
              groups={categorySelectGroups}
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
              Wallet
            </label>
            <SelectDropdown
              ariaLabel="Filter by wallet"
              value={accountFilter}
              onChange={setAccountFilter}
              searchable
              searchPlaceholder="Search wallets or cards…"
              groups={accountSelectGroups}
            />
          </div>

          {availableTags.length > 0 && (
            <div>
              <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
                #Tags
              </label>
              <div className="flex flex-wrap gap-1.5">
                {availableTags.slice(0, 16).map(({tag}) => {
                  const active = selectedTags.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => toggleTagFilter(tag)}
                      className={`min-h-[32px] rounded-xl border px-2.5 text-xs font-medium transition ${
                        active
                          ? 'border-brand-ink bg-accent text-brand-ink font-semibold'
                          : 'border-[#E2E0EC] dark:border-[#26262C] bg-[#F8F7FC] dark:bg-[#0E0E11] text-[#4E5D6C] dark:text-[#9AA8B6]'
                      }`}
                    >
                      #{tag}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
              Space
            </label>
            <SpaceDropdown
              mode="filter"
              value={scopeFilter}
              onChange={setScopeFilter}
              variant="field"
              align="match"
              ariaLabel="Filter by space"
            />
          </div>

          {spaceMembers.length > 1 && (
            <div>
              <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
                Member
              </label>
              <SelectDropdown
                ariaLabel="Filter by member"
                value={memberFilter}
                onChange={setMemberFilter}
                options={[
                  {value: 'all', label: 'All Members'},
                  ...spaceMembers.map((m) => ({
                    value: m.uid,
                    label: m.isMe ? `${m.name} (You)` : m.name,
                  })),
                ]}
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
              Sort Order
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              {SORT_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSortBy(opt.id)}
                  className={`min-h-[38px] rounded-xl border px-3 text-xs font-semibold transition ${
                    sortBy === opt.id
                      ? 'border-brand-ink bg-accent text-brand-ink'
                      : 'border-[#E2E0EC] dark:border-[#26262C] bg-[#F8F7FC] dark:bg-[#0E0E11] text-[#4E5D6C] dark:text-[#9AA8B6]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {onOpenCsvImport && (
            <button
              type="button"
              onClick={() => {
                setMobileFiltersOpen(false);
                onOpenCsvImport();
              }}
              className="w-full inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-2xl border border-[#E2E0EC] dark:border-[#26262C] bg-[#F8F7FC] dark:bg-[#0E0E11] text-xs font-semibold text-[#111820] dark:text-[#F1F5F9]"
            >
              <Upload className="h-4 w-4 text-brand-ink" />
              <span>Import CSV</span>
            </button>
          )}
        </div>
        )}
      </SheetModal>

      {/* Portaled Row 3-Dot Action Popover (never clipped by sibling rows; auto-flips near bottom) */}
      <FloatingPopover
        open={Boolean(openRowMenu)}
        anchorRef={rowMenuAnchorRef}
        onClose={() => setOpenRowMenu(null)}
        align="right"
        minWidth={172}
        maxWidth={204}
        offset={6}
        className="p-1.5 rounded-2xl"
      >
        {openRowMenu && (
          <div role="menu" data-row-action-menu className="space-y-0.5">
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                const targetTx = openRowMenu.tx;
                setOpenRowMenu(null);
                setEditingTx(targetTx);
                setTxModalMounted(true);
                setTxModalOpen(true);
              }}
              className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-medium text-[#111820] dark:text-[#F4F4F6] hover:bg-accent transition"
            >
              <StickyNote className="h-3.5 w-3.5 text-brand-ink" />
              View / Edit details
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={(e) => {
                const targetTx = openRowMenu.tx;
                setOpenRowMenu(null);
                void handleQuickDuplicate(targetTx, e);
              }}
              className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-medium text-[#111820] dark:text-[#F4F4F6] hover:bg-accent transition"
            >
              <Copy className="h-3.5 w-3.5 text-brand-ink" />
              Duplicate today
            </button>
            {(!user || openRowMenu.tx.ownerId === user.uid) && (
              <button
                type="button"
                role="menuitem"
                onClick={(e) => {
                  const targetTx = openRowMenu.tx;
                  setOpenRowMenu(null);
                  void handleQuickDelete(targetTx, e);
                }}
                className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-medium text-[#C84050] dark:text-[#F87D8A] hover:bg-[#FCEEEF] dark:hover:bg-[#351820] transition"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete (Undo)
              </button>
            )}
          </div>
        )}
      </FloatingPopover>

      {/* Transaction Details Sheet (Desktop Slide-Over Drawer / Mobile Swipe-Down Bottom Sheet) */}
      {(txModalMounted || txModalOpen) && (
        <Suspense fallback={null}>
          <TransactionModal
            open={txModalOpen}
            editing={editingTx}
            defaultMonthKey={monthKey}
            onFilterByMerchant={(merchantName) => {
              setSearchQuery(merchantName);
              setDateRangeMode('all');
              setSelectedDate(null);
            }}
            onClose={() => {
              setTxModalOpen(false);
              setEditingTx(null);
            }}
          />
        </Suspense>
      )}
    </div>
  );
};
