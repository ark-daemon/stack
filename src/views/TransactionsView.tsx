import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  ArrowLeftRight,
  ArrowUpDown,
  Calendar as CalendarIcon,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Gift,
  LayoutGrid,
  List,
  MoreVertical,
  Plus,
  RotateCcw,
  Scale,
  Search,
  SlidersHorizontal,
  Trash2,
  Upload,
  Wallet,
  X,
} from '../components/icons';
import {CategoryIcon} from '../components/CategoryIcon';
import {DatePicker} from '../components/DatePicker';
import {MerchantLogo, resolveMerchantBrand} from '../components/MerchantLogo';
import {SelectDropdown} from '../components/SelectDropdown';
import {SheetModal} from '../components/SheetModal';
import {TransactionModal} from '../components/TransactionModal';
import {useFinance} from '../context/FinanceContext';
import {useToast} from '../context/ToastContext';
import {isExcludedFromCashflow} from '../lib/financeMetrics';
import {
  buildAccountSelectGroups,
  buildCategorySelectOptions,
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

type SearchField = 'all' | 'merchant' | 'category' | 'date';
type DateRangeMode = 'today' | 'week' | 'month' | 'all';
type TypeFilter = 'all' | TransactionType;
type SortOption = 'newest' | 'oldest' | 'amount_desc' | 'amount_asc';

const WEEKDAY_HEADERS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const TX_PAGE_SIZE = 60;

const SORT_OPTIONS: {id: SortOption; label: string}[] = [
  {id: 'newest', label: 'Newest first'},
  {id: 'oldest', label: 'Oldest first'},
  {id: 'amount_desc', label: 'Highest amount'},
  {id: 'amount_asc', label: 'Lowest amount'},
];

const SEARCH_FIELD_OPTIONS: {id: SearchField; label: string; placeholder: string}[] = [
  {
    id: 'all',
    label: 'All',
    placeholder: 'Search by merchant, category, or date (e.g. Starbucks, Dining, Nov 21)…',
  },
  {
    id: 'merchant',
    label: 'Merchant',
    placeholder: 'Filter by merchant name (e.g. Starbucks, Grab, Amazon)…',
  },
  {
    id: 'category',
    label: 'Category',
    placeholder: 'Filter by category (e.g. Groceries, Dining, Salary)…',
  },
  {
    id: 'date',
    label: 'Date',
    placeholder: 'Filter by date (e.g. 2026-11-21, Nov 21, 11/21, Today)…',
  },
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

const MONTH_NAME_TO_NUM: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

function buildDateSearchHaystack(isoDate: string): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) {
    return isoDate.toLowerCase();
  }
  const [y, m, d] = parts;
  const dateObj = new Date(y, m - 1, d);
  const mm = String(m).padStart(2, '0');
  const dd = String(d).padStart(2, '0');
  const longMonth = new Intl.DateTimeFormat('en-US', {month: 'long'}).format(dateObj);
  const shortMonth = new Intl.DateTimeFormat('en-US', {month: 'short'}).format(dateObj);
  const longWeekday = new Intl.DateTimeFormat('en-US', {weekday: 'long'}).format(dateObj);
  const shortWeekday = new Intl.DateTimeFormat('en-US', {weekday: 'short'}).format(dateObj);

  return [
    isoDate,
    `${y}/${mm}/${dd}`,
    `${y}/${m}/${d}`,
    `${mm}/${dd}/${y}`,
    `${m}/${d}/${y}`,
    `${mm}/${dd}`,
    `${m}/${d}`,
    `${mm}-${dd}`,
    `${m}-${d}`,
    `${shortMonth} ${d} ${y}`,
    `${longMonth} ${d} ${y}`,
    `${d} ${shortMonth} ${y}`,
    `${d} ${longMonth} ${y}`,
    `${shortWeekday} ${shortMonth} ${d}`,
    `${longWeekday} ${longMonth} ${d}`,
    formatDayHeading(isoDate),
    formatRelativeDate(isoDate),
  ]
    .join(' ')
    .toLowerCase();
}

function queryTargetsOtherMonth(
  query: string,
  currentMonthKey: string,
  searchField: SearchField,
): boolean {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return false;
  const [curYearStr, curMonthStr] = currentMonthKey.split('-');
  const curYear = Number(curYearStr);
  const curMonth = Number(curMonthStr);

  // Explicit ISO year-month (e.g. 2026-10 or 2026/10)
  const isoMatch = normalized.match(/\b(20\d{2})[-/](\d{1,2})\b/);
  if (isoMatch) {
    const qYear = Number(isoMatch[1]);
    const qMonth = Number(isoMatch[2]);
    if (qMonth >= 1 && qMonth <= 12 && (qYear !== curYear || qMonth !== curMonth)) {
      return true;
    }
  }

  // Explicit 4-digit year different from current year
  const yearMatch = normalized.match(/\b(20\d{2})\b/);
  if (yearMatch && Number(yearMatch[1]) !== curYear) {
    return true;
  }

  // Explicit slash month/day (e.g. 10/15 or 10/15/2026)
  const slashMatch = normalized.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(20\d{2}))?\b/);
  if (slashMatch) {
    const qMonth = Number(slashMatch[1]);
    const qYear = slashMatch[3] ? Number(slashMatch[3]) : curYear;
    if (qMonth >= 1 && qMonth <= 12 && (qMonth !== curMonth || qYear !== curYear)) {
      return true;
    }
  }

  // Explicit month name word (e.g. "oct", "october")
  const words = normalized.split(/[\s,/-]+/).filter(Boolean);
  for (const word of words) {
    const monthNum = MONTH_NAME_TO_NUM[word];
    if (!monthNum) continue;
    if (word === 'may' && searchField !== 'date' && !/\d/.test(normalized)) {
      continue;
    }
    if (monthNum !== curMonth) {
      return true;
    }
  }

  return false;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const HighlightText: React.FC<{text: string; tokens: string[]; active: boolean}> = ({
  text,
  tokens,
  active,
}) => {
  if (!active || tokens.length === 0 || !text) {
    return <>{text}</>;
  }
  const uniqueTokens = Array.from(new Set(tokens.filter(Boolean))).sort(
    (a, b) => b.length - a.length,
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
        ),
      )}
    </>
  );
};

const SwipeableTxRow: React.FC<{
  disabled?: boolean;
  roundedClass?: string;
  allowOverflow?: boolean;
  onDuplicate: () => void;
  onDelete: () => void;
  children: React.ReactNode;
}> = ({
  disabled = false,
  roundedClass = 'rounded-2xl',
  allowOverflow = false,
  onDuplicate,
  onDelete,
  children,
}) => {
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const startRef = useRef<{x: number; y: number; pointerId: number} | null>(null);
  const axisRef = useRef<'none' | 'x' | 'y'>('none');
  const didSwipeRef = useRef(false);
  const crossedThresholdRef = useRef<'none' | 'left' | 'right'>('none');
  const offsetRef = useRef(0);

  const THRESHOLD = 84;
  const MAX_DRAG = 116;

  const resetSwipe = () => {
    startRef.current = null;
    axisRef.current = 'none';
    crossedThresholdRef.current = 'none';
    offsetRef.current = 0;
    setDragging(false);
    setOffset(0);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    // Ignore drags starting on interactive nested buttons like the overflow menu trigger
    const targetEl = e.target as HTMLElement | null;
    if (targetEl?.closest('[data-no-swipe="true"]')) return;
    startRef.current = {x: e.clientX, y: e.clientY, pointerId: e.pointerId};
    axisRef.current = 'none';
    didSwipeRef.current = false;
    crossedThresholdRef.current = 'none';
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = startRef.current;
    if (!start || disabled) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;

    if (axisRef.current === 'none') {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
        axisRef.current = 'y';
        return;
      }
      if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.35) {
        axisRef.current = 'x';
        didSwipeRef.current = true;
        setDragging(true);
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

    // Gentle resistance beyond threshold
    let next = dx;
    if (Math.abs(next) > THRESHOLD) {
      const extra = Math.abs(next) - THRESHOLD;
      next = Math.sign(next) * Math.min(MAX_DRAG, THRESHOLD + extra * 0.35);
    }
    offsetRef.current = next;
    setOffset(next);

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
    if (!startRef.current) return;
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
        if (finalOffset <= -THRESHOLD) {
          onDelete();
        } else if (finalOffset >= THRESHOLD) {
          onDuplicate();
        }
      }
    }
  };

  const isSwiping = Math.abs(offset) > 1;
  const dupArmed = offset >= THRESHOLD;
  const delArmed = offset <= -THRESHOLD;

  return (
    <div
      data-swipeable-row="true"
      className={`relative touch-pan-y select-none ${roundedClass} ${
        allowOverflow && !isSwiping ? 'overflow-visible' : 'overflow-hidden'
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
      {/* Revealed Action Trays (rendered only while swiping so zero bleed at rest) */}
      {isSwiping && offset > 0 && (
        <div
          aria-hidden="true"
          className={`absolute inset-y-0 left-0 right-0 flex items-center justify-start px-4 transition-colors duration-150 ${
            dupArmed
              ? 'bg-[#5F5296] text-white'
              : 'bg-[#EBE5FF] dark:bg-[#2B2058] text-brand-ink dark:text-[#DDD5FE]'
          }`}
        >
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
            <Copy className="h-4 w-4" />
            <span>{dupArmed ? 'Release to duplicate' : 'Duplicate'}</span>
          </span>
        </div>
      )}
      {isSwiping && offset < 0 && (
        <div
          aria-hidden="true"
          className={`absolute inset-y-0 left-0 right-0 flex items-center justify-end px-4 transition-colors duration-150 ${
            delArmed
              ? 'bg-[#C84050] text-white'
              : 'bg-[#FCEEEF] dark:bg-[#3E1A22] text-[#C84050] dark:text-[#F87D8A]'
          }`}
        >
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
            <span>{delArmed ? 'Release to delete' : 'Delete'}</span>
            <Trash2 className="h-4 w-4" />
          </span>
        </div>
      )}

      {/* Foreground Row Content */}
      <div
        style={{
          transform: isSwiping ? `translate3d(${offset}px, 0, 0)` : undefined,
        }}
        className={dragging ? '' : 'transition-transform duration-200 ease-out'}
      >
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
  const {
    user,
    transactions,
    accounts,
    creditCards,
    categories,
    currency,
    privacyMode,
    togetherSpace,
    spaceMembers,
    convertToBase,
    saveTransaction,
    deleteTransaction,
  } = useFinance();
  const {showToast} = useToast();

  const [monthKey, setMonthKey] = useState(getCurrentMonthKey());
  const [dateRangeMode, setDateRangeMode] = useState<DateRangeMode>(() => {
    try {
      const saved = window.localStorage.getItem('stakd_tx_range_v1');
      if (saved === 'today' || saved === 'week' || saved === 'month' || saved === 'all') {
        return saved;
      }
    } catch {
      // ignore storage errors
    }
    return 'today';
  });
  const [focusDayISO, setFocusDayISO] = useState<string>(() => getTodayISO());
  const [collapsedDays, setCollapsedDays] = useState<Record<string, boolean>>({});
  const handleSetDateRangeMode = (next: DateRangeMode) => {
    if (next !== dateRangeMode) triggerHaptic('selection');
    setDateRangeMode(next);
    setSelectedDate(null);
    if (next === 'today') {
      setFocusDayISO(getTodayISO());
    }
    try {
      window.localStorage.setItem('stakd_tx_range_v1', next);
    } catch {
      // ignore storage errors
    }
  };
  const [searchQuery, setSearchQuery] = useState('');
  const [searchField, setSearchField] = useState<SearchField>('all');
  const [sortBy, setSortBy] = useState<SortOption>('newest');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [accountFilter, setAccountFilter] = useState<string>('all');
  const [scopeFilter, setScopeFilter] = useState<ScopeFilter>('all');
  const [memberFilter, setMemberFilter] = useState<string>('all');
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [showMobileCalendar, setShowMobileCalendar] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [openCardMenuId, setOpenCardMenuId] = useState<string | null>(null);
  const [visibleLimit, setVisibleLimit] = useState(TX_PAGE_SIZE);

  useEffect(() => {
    const trimmed = (initialSearchQuery || '').trim();
    if (!trimmed) return;
    setSearchField('merchant');
    setSearchQuery(trimmed);
    setDateRangeMode('all');
    setSelectedDate(null);
    setMobileSearchOpen(true);
    onConsumedInitialSearch?.();
  }, [initialSearchQuery, onConsumedInitialSearch]);

  useEffect(() => {
    if (!openCardMenuId) return;
    const closeMenu = () => setOpenCardMenuId(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenCardMenuId(null);
    };
    window.addEventListener('click', closeMenu);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('click', closeMenu);
      window.removeEventListener('keydown', onKey);
    };
  }, [openCardMenuId]);

  useEffect(() => {
    setVisibleLimit(TX_PAGE_SIZE);
  }, [
    monthKey,
    dateRangeMode,
    selectedDate,
    searchQuery,
    searchField,
    typeFilter,
    categoryFilter,
    accountFilter,
    scopeFilter,
    memberFilter,
    sortBy,
  ]);

  const [txModalOpen, setTxModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [txViewMode, setTxViewMode] = useState<'list' | 'cards'>(() => {
    try {
      const saved = window.localStorage.getItem('stakd_tx_view_v2');
      if (saved === 'list' || saved === 'cards') return saved;
    } catch {
      // ignore storage errors
    }
    return typeof window !== 'undefined' && window.innerWidth < 640 ? 'list' : 'cards';
  });

  const handleSetTxViewMode = (next: 'list' | 'cards') => {
    if (next === txViewMode) return;
    triggerHaptic('selection');
    setTxViewMode(next);
    try {
      window.localStorage.setItem('stakd_tx_view_v2', next);
    } catch {
      // ignore storage errors
    }
  };

  const todayISO = getTodayISO();
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const mobileCalendarBtnRef = useRef<HTMLButtonElement | null>(null);
  const mobileCalendarPanelRef = useRef<HTMLDivElement | null>(null);

  useTriggerOriginAnimation(mobileCalendarPanelRef, showMobileCalendar, {
    mode: 'disclosure',
    triggerRef: mobileCalendarBtnRef,
  });

  // Keyboard shortcut: "/" focuses real-time search when not typing in an input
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

  const categoryMap = useMemo(() => {
    return new Map(categories.map((c) => [c.id, c]));
  }, [categories]);

  const accountMap = useMemo(() => {
    const map = new Map<string, {id: string; name: string; institution: string}>();
    for (const a of accounts) {
      map.set(a.id, {id: a.id, name: a.name, institution: a.institution});
    }
    for (const c of creditCards) {
      map.set(c.id, {id: c.id, name: c.name, institution: c.issuer || 'Credit Card'});
    }
    return map;
  }, [accounts, creditCards]);

  const queryTokens = useMemo(
    () =>
      searchQuery
        .trim()
        .toLowerCase()
        .split(/[\s,]+/)
        .filter(Boolean),
    [searchQuery],
  );

  // Precompute rich searchable date strings once per unique ISO date
  const dateHaystackMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const tx of transactions) {
      if (tx.date && !map.has(tx.date)) {
        map.set(tx.date, buildDateSearchHaystack(tx.date));
      }
    }
    return map;
  }, [transactions]);

  const autoExpandAllDates = useMemo(() => {
    if (dateRangeMode === 'all' || queryTokens.length === 0) return false;
    if (dateRangeMode === 'today' || dateRangeMode === 'week') return true;
    return queryTargetsOtherMonth(searchQuery, monthKey, searchField);
  }, [dateRangeMode, queryTokens.length, searchQuery, monthKey, searchField]);

  const effectiveAllDates = dateRangeMode === 'all' || autoExpandAllDates;
  const weekStartISO = useMemo(() => shiftIsoDate(todayISO, -6), [todayISO]);

  // Core predicate shared between scoped month view and all-dates count lookup
  const matchesNonDateFilters = useMemo(() => {
    return (t: Transaction): boolean => {
      if (scopeFilter === 'mine' && t.scope === 'together') return false;
      if (scopeFilter === 'together' && t.scope !== 'together') return false;
      if (memberFilter !== 'all' && t.ownerId !== memberFilter) return false;
      if (typeFilter !== 'all') {
        if (t.isReconciliation || t.type !== typeFilter) return false;
      }
      if (categoryFilter !== 'all' && t.categoryId !== categoryFilter) return false;
      if (
        accountFilter !== 'all' &&
        t.accountId !== accountFilter &&
        t.toAccountId !== accountFilter
      ) {
        return false;
      }

      if (queryTokens.length > 0) {
        const liveCatName = categoryMap.get(t.categoryId)?.name ?? '';
        const fromAcc = t.accountId ? accountMap.get(t.accountId) : undefined;
        const toAcc = t.toAccountId ? accountMap.get(t.toAccountId) : undefined;

        const merchantHay = (t.merchant ?? '').toLowerCase();

        const categoryHay = [
          t.categoryName,
          liveCatName,
          t.type === 'transfer' ? 'transfer' : '',
          t.type === 'income' ? 'income' : '',
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();

        const dateHay = dateHaystackMap.get(t.date) ?? t.date.toLowerCase();

        const accountHay = [
          t.accountName,
          t.toAccountName,
          fromAcc?.name,
          fromAcc?.institution,
          toAcc?.name,
          toAcc?.institution,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();

        const noteHay = (t.note ?? '').toLowerCase();

        const targetHay =
          searchField === 'merchant'
            ? merchantHay
            : searchField === 'category'
              ? categoryHay
              : searchField === 'date'
                ? dateHay
                : `${merchantHay} ${categoryHay} ${dateHay} ${accountHay} ${noteHay} ${(t.tags ?? []).map((tag) => `#${tag} ${tag}`).join(' ')}`;

        for (const token of queryTokens) {
          if (!targetHay.includes(token)) return false;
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
    queryTokens,
    searchField,
    categoryMap,
    accountMap,
    dateHaystackMap,
  ]);

  // Transactions matching all non-date filters across every month
  const allDatesFiltered = useMemo(
    () => transactions.filter(matchesNonDateFilters),
    [transactions, matchesNonDateFilters],
  );

  // Baseline count in current date range before search/attribute filters
  const baseRangeCount = useMemo(() => {
    if (effectiveAllDates) return transactions.length;
    if (dateRangeMode === 'today') return transactions.filter((t) => t.date === focusDayISO).length;
    if (dateRangeMode === 'week') {
      return transactions.filter((t) => t.date >= weekStartISO && t.date <= todayISO).length;
    }
    return transactions.filter((t) => t.monthKey === monthKey).length;
  }, [transactions, effectiveAllDates, dateRangeMode, focusDayISO, weekStartISO, todayISO, monthKey]);

  // Filtered transactions for active date range (today, week, month, or all dates)
  const scopedTransactions = useMemo(() => {
    if (effectiveAllDates) return allDatesFiltered;
    if (dateRangeMode === 'today') {
      return allDatesFiltered.filter((t) => t.date === focusDayISO);
    }
    if (dateRangeMode === 'week') {
      return allDatesFiltered.filter((t) => t.date >= weekStartISO && t.date <= todayISO);
    }
    return allDatesFiltered.filter((t) => t.monthKey === monthKey);
  }, [allDatesFiltered, effectiveAllDates, dateRangeMode, focusDayISO, weekStartISO, todayISO, monthKey]);

  const thisMonthFilteredCount = useMemo(
    () => allDatesFiltered.filter((t) => t.monthKey === getCurrentMonthKey()).length,
    [allDatesFiltered]
  );

  // Transactions belonging to the calendar's displayed month
  const calendarMonthTransactions = useMemo(
    () => allDatesFiltered.filter((t) => t.monthKey === monthKey),
    [allDatesFiltered, monthKey],
  );

  // Visible ledger transactions (respects selected calendar date)
  const visibleTransactions = useMemo(() => {
    if (!selectedDate) return scopedTransactions;
    return scopedTransactions.filter((t) => t.date === selectedDate);
  }, [scopedTransactions, selectedDate]);

  // KPI metrics (transfers and reconciliation adjustments excluded from income/expense)
  const kpis = useMemo(() => {
    let income = 0;
    let expenses = 0;
    for (const tx of visibleTransactions) {
      if (isExcludedFromCashflow(tx)) continue;
      const base = convertToBase(tx.amount, tx.currency ?? currency);
      if (tx.type === 'income') income += base;
      else if (tx.type === 'expense') expenses += base;
    }
    return {income, expenses, net: income - expenses};
  }, [visibleTransactions, convertToBase, currency]);

  // Sorted visible transactions (used for flat amount sort, day-group inner order, and CSV export)
  const sortedTransactions = useMemo(() => {
    const list = [...visibleTransactions];
    list.sort((a, b) => {
      if (sortBy === 'amount_desc' || sortBy === 'amount_asc') {
        const amtA = convertToBase(a.amount, a.currency ?? currency);
        const amtB = convertToBase(b.amount, b.currency ?? currency);
        if (amtA !== amtB) {
          return sortBy === 'amount_desc' ? amtB - amtA : amtA - amtB;
        }
        const dateDiff = b.date.localeCompare(a.date);
        if (dateDiff !== 0) return dateDiff;
        return getTxTimestampMs(b) - getTxTimestampMs(a);
      }

      const dateDiff =
        sortBy === 'oldest' ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date);
      if (dateDiff !== 0) return dateDiff;
      const timeDiff = getTxTimestampMs(b) - getTxTimestampMs(a);
      return sortBy === 'oldest' ? -timeDiff : timeDiff;
    });
    return list;
  }, [visibleTransactions, sortBy, convertToBase, currency]);

  const isAmountSort = sortBy === 'amount_desc' || sortBy === 'amount_asc';

  const paginatedTransactions = useMemo(
    () => sortedTransactions.slice(0, visibleLimit),
    [sortedTransactions, visibleLimit],
  );

  // Compute full-day totals (outflows, inflows, net) from all matching rows so partial pages keep true day totals
  const fullDayTotalsMap = useMemo(() => {
    const map = new Map<string, {income: number; expense: number; net: number}>();
    for (const tx of sortedTransactions) {
      const prev = map.get(tx.date) ?? {income: 0, expense: 0, net: 0};
      if (isExcludedFromCashflow(tx)) {
        if (!map.has(tx.date)) map.set(tx.date, prev);
        continue;
      }
      const base = convertToBase(tx.amount, tx.currency ?? currency);
      if (tx.type === 'income') {
        prev.income += base;
        prev.net += base;
      } else if (tx.type === 'expense') {
        prev.expense += base;
        prev.net -= base;
      }
      map.set(tx.date, prev);
    }
    return map;
  }, [sortedTransactions, convertToBase, currency]);

  // Day-grouped ledger (for newest-first & oldest-first sorting)
  const dayGroups = useMemo(() => {
    const groups = new Map<
      string,
      {date: string; items: Transaction[]; income: number; expense: number; net: number}
    >();
    for (const tx of paginatedTransactions) {
      const totals = fullDayTotalsMap.get(tx.date) ?? {income: 0, expense: 0, net: 0};
      const existing = groups.get(tx.date) ?? {
        date: tx.date,
        items: [],
        ...totals,
      };
      existing.items.push(tx);
      groups.set(tx.date, existing);
    }
    return Array.from(groups.values()).sort((a, b) =>
      sortBy === 'oldest' ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date),
    );
  }, [paginatedTransactions, fullDayTotalsMap, sortBy]);

  // Calendar grid & daily spend pace thresholds
  const calendarData = useMemo(() => {
    const [yStr, mStr] = monthKey.split('-');
    const year = Number(yStr);
    const monthIdx = Number(mStr) - 1;
    const firstDayOfWeek = new Date(year, monthIdx, 1).getDay();
    const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();

    const dailyMap = new Map<string, {income: number; expense: number; net: number; count: number}>();
    for (const tx of calendarMonthTransactions) {
      const cur = dailyMap.get(tx.date) ?? {income: 0, expense: 0, net: 0, count: 0};
      if (!isExcludedFromCashflow(tx)) {
        const base = convertToBase(tx.amount, tx.currency ?? currency);
        if (tx.type === 'income') {
          cur.income += base;
          cur.net += base;
        } else if (tx.type === 'expense') {
          cur.expense += base;
          cur.net -= base;
        }
      }
      cur.count += 1;
      dailyMap.set(tx.date, cur);
    }

    const expenseDays = Array.from(dailyMap.values())
      .map((d) => d.expense)
      .filter((v) => v > 0);
    const avgDailyExpense =
      expenseDays.length > 0
        ? expenseDays.reduce((s, v) => s + v, 0) / expenseDays.length
        : 0;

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
      } else if (stats.income > 0 && stats.expense === 0) {
        pace = 'under';
      }
      cells.push({day, iso, ...stats, pace});
    }
    return {cells, avgDailyExpense};
  }, [monthKey, calendarMonthTransactions, convertToBase, currency]);

  const secondaryFilterCount =
    (categoryFilter !== 'all' ? 1 : 0) +
    (accountFilter !== 'all' ? 1 : 0) +
    (scopeFilter !== 'all' ? 1 : 0) +
    (memberFilter !== 'all' ? 1 : 0);

  const mobileFilterBadgeCount =
    secondaryFilterCount +
    (typeFilter !== 'all' ? 1 : 0) +
    (sortBy !== 'newest' ? 1 : 0);

  const hasActiveFilters =
    queryTokens.length > 0 ||
    typeFilter !== 'all' ||
    categoryFilter !== 'all' ||
    accountFilter !== 'all' ||
    scopeFilter !== 'all' ||
    memberFilter !== 'all' ||
    selectedDate !== null ||
    dateRangeMode === 'all';

  const activeFilterSummary = useMemo(() => {
    const parts: string[] = [];
    if (queryTokens.length > 0) {
      const fieldLabel =
        SEARCH_FIELD_OPTIONS.find((f) => f.id === searchField)?.label ?? 'All';
      parts.push(`${fieldLabel}: "${searchQuery.trim()}"`);
    }
    if (typeFilter !== 'all') {
      parts.push(
        typeFilter === 'expense'
          ? 'Expenses'
          : typeFilter === 'income'
            ? 'Income'
            : 'Transfers',
      );
    }
    if (categoryFilter !== 'all') {
      parts.push(`Category: ${categoryMap.get(categoryFilter)?.name ?? 'Selected'}`);
    }
    if (accountFilter !== 'all') {
      parts.push(`Account: ${accountMap.get(accountFilter)?.name ?? 'Selected'}`);
    }
    if (scopeFilter === 'mine') {
      parts.push('Personal only');
    } else if (scopeFilter === 'together' && togetherSpace) {
      parts.push(togetherSpace.name);
    }
    if (memberFilter !== 'all') {
      const member = spaceMembers.find((m) => m.uid === memberFilter);
      if (member) parts.push(`Member: ${member.name}`);
    }
    if (selectedDate) {
      parts.push(formatDayHeading(selectedDate));
    }
    if (sortBy !== 'newest') {
      const sortLabel = SORT_OPTIONS.find((opt) => opt.id === sortBy)?.label;
      if (sortLabel) parts.push(`Sorted: ${sortLabel}`);
    }
    return parts;
  }, [
    queryTokens,
    searchField,
    searchQuery,
    typeFilter,
    categoryFilter,
    categoryMap,
    accountFilter,
    accountMap,
    scopeFilter,
    togetherSpace,
    memberFilter,
    spaceMembers,
    selectedDate,
    sortBy,
  ]);

  const clearAllFilters = () => {
    setSearchQuery('');
    setSearchField('all');
    setMobileSearchOpen(false);
    setSortBy('newest');
    setTypeFilter('all');
    setCategoryFilter('all');
    setAccountFilter('all');
    setScopeFilter('all');
    setMemberFilter('all');
    setSelectedDate(null);
    setFocusDayISO(todayISO);
    handleSetDateRangeMode('today');
  };

  const handleMonthShift = (delta: number) => {
    handleSetDateRangeMode('month');
    setMonthKey((prev) => shiftMonthKey(prev, delta));
    setSelectedDate(null);
  };

  const handleDayShift = (delta: number) => {
    triggerHaptic('selection');
    setFocusDayISO((prev) => shiftIsoDate(prev, delta));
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
    showToast(
      `Duplicated "${tx.merchant}" for today`,
      created
        ? {
            tone: 'success',
            actionLabel: 'Undo',
            onAction: async () => {
              await deleteTransaction(created);
              showToast('Removed duplicate');
            },
          }
        : {tone: 'success'}
    );
  };

  const handleQuickDelete = async (tx: Transaction, e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (user && tx.ownerId !== user.uid) return;
    const deleted = {...tx};
    await deleteTransaction(tx);
    showToast(`Deleted "${deleted.merchant}"`, {
      tone: 'danger',
      actionLabel: 'Undo',
      onAction: async () => {
        await saveTransaction({
          type: deleted.type,
          amount: deleted.amount,
          currency: deleted.currency ?? currency,
          categoryId: deleted.categoryId,
          categoryName: deleted.categoryName,
          merchant: deleted.merchant,
          note: deleted.note,
          date: deleted.date,
          time: deleted.time,
          accountId: deleted.accountId,
          accountName: deleted.accountName,
          toAccountId: deleted.toAccountId,
          toAccountName: deleted.toAccountName,
          toAmount: deleted.toAmount,
          toCurrency: deleted.toCurrency,
          transferFee: deleted.transferFee,
          fee: deleted.fee,
          cashback: deleted.cashback,
          cashbackAccountId: deleted.cashbackAccountId,
          cashbackAccountName: deleted.cashbackAccountName,
          isReconciliation: deleted.isReconciliation,
          tags: deleted.tags,
          scope: deleted.scope ?? 'mine',
        });
        showToast('Transaction restored', {tone: 'success'});
      },
    });
  };

  const activeSearchOption =
    SEARCH_FIELD_OPTIONS.find((opt) => opt.id === searchField) ?? SEARCH_FIELD_OPTIONS[0];

  const renderCalendarCard = () => (
    <div className="surface-card rounded-[28px] p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2 mb-4">
        <div>
          <p className="text-xs font-medium text-[#738291] dark:text-[#6E7E8F]">Cashflow Calendar</p>
          <p className="mt-0.5 text-sm font-semibold text-[#111820] dark:text-[#F1F5F9]">
            {formatMonthLabel(monthKey)}
          </p>
        </div>
        {selectedDate && (
          <button
            type="button"
            onClick={() => setSelectedDate(null)}
            className="inline-flex items-center gap-1 rounded-xl bg-[#E6E6FA] dark:bg-[#21203B] px-2.5 py-1 text-xs font-medium text-brand-ink whitespace-nowrap shrink-0"
          >
            {formatDayHeading(selectedDate)}
            <X className="h-3 w-3" />
          </button>
        )}
      </div>

      <div className="grid grid-cols-7 gap-0.5 sm:gap-1 text-center mb-1.5">
        {WEEKDAY_HEADERS.map((d) => (
          <span key={d} className="text-[11px] font-medium text-[#738291] dark:text-[#6E7E8F] py-1">
            <span className="sm:hidden">{d.slice(0, 1)}</span>
            <span className="hidden sm:inline">{d}</span>
          </span>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-0.5 sm:gap-1">
        {calendarData.cells.map((cell, idx) => {
          if (!cell) {
            return <div key={`empty_${idx}`} className="h-14 rounded-xl" />;
          }
          const isSelected = selectedDate === cell.iso;
          const isToday = cell.iso === todayISO;
          const hasActivity = cell.count > 0;
          const paceDotColor =
            cell.pace === 'under'
              ? 'bg-[#1F7A5A] dark:bg-[#4ADEA8]'
              : cell.pace === 'near'
                ? 'bg-[#B87318] dark:bg-[#F0B95B]'
                : cell.pace === 'over'
                  ? 'bg-[#C84050] dark:bg-[#F87D8A]'
                  : 'bg-transparent';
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
              title={cellTitle}
              onClick={() => {
                setDateRangeMode('month');
                setSelectedDate((prev) => (prev === cell.iso ? null : cell.iso));
              }}
              className={`flex h-14 flex-col items-center justify-between rounded-xl border px-0.5 py-1 sm:px-1 sm:py-1.5 text-center transition ${
                isSelected
                  ? 'border-brand-ink bg-[#E6E6FA] dark:bg-[#21203B]'
                  : isToday
                    ? 'border-brand-ink/50 bg-[#F8F6FF] dark:bg-[#1B1533]'
                    : hasActivity
                      ? 'border-[#111820]/[0.06] dark:border-white/[0.06] bg-[#F8F7FC] dark:bg-[#0F0D18] hover:border-[#111820]/[0.14] dark:hover:border-white/[0.14]'
                      : 'border-transparent hover:bg-[#F1F0F6] dark:hover:bg-[#1C192B]'
              }`}
            >
              <div className="flex w-full items-center justify-between px-0.5">
                <span
                  className={`text-[11px] font-medium tabular-nums ${
                    isSelected || isToday
                      ? 'text-brand-ink font-semibold'
                      : 'text-[#4E5D6C] dark:text-[#9AA8B6]'
                  }`}
                >
                  {cell.day}
                </span>
                <span className={`h-1.5 w-1.5 rounded-full ${paceDotColor}`} />
              </div>

              {hasActivity && cell.net !== 0 ? (
                <span
                  className={`text-[9px] font-semibold tracking-tighter tabular-nums truncate w-full leading-tight ${
                    cell.net > 0
                      ? 'text-[#1F7A5A] dark:text-[#4ADEA8]'
                      : 'text-[#C84050] dark:text-[#F87D8A]'
                  }`}
                >
                  {formatCalendarCompact(cell.net, currency, {
                    signed: true,
                    masked: privacyMode,
                  })}
                </span>
              ) : hasActivity ? (
                <span className="tabular-nums text-[10px] text-[#738291] dark:text-[#6E7E8F]">⇄</span>
              ) : (
                <span className="h-3" />
              )}
            </button>
          );
        })}
      </div>

      {/* Pace Legend */}
      <div className="mt-4 pt-3 border-t border-[#111820]/[0.06] dark:border-white/[0.06] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#738291] dark:text-[#6E7E8F]">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#1F7A5A] dark:bg-[#4ADEA8]" /> Under avg
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#B87318] dark:bg-[#F0B95B]" /> Near avg
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#C84050] dark:bg-[#F87D8A]" /> Over avg
          </span>
        </div>
        {calendarData.avgDailyExpense > 0 && (
          <span className="tabular-nums">
            Avg{' '}
            {formatCurrency(calendarData.avgDailyExpense, currency, {
              compact: true,
              masked: privacyMode,
            })}
            /d
          </span>
        )}
      </div>
    </div>
  );

  return (
    <div className="space-y-3 sm:space-y-5">
      {/* Header: Title + subtitle on top, compact left-aligned List/Cards toggle + actions below */}
      <div className="space-y-3">
        <div className="hidden lg:flex items-end justify-between gap-4">
          <div className="min-w-0">
            <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-[-0.025em] text-[#111820] dark:text-[#F1F5F9]">
              Activity
            </h1>
            <p className="mt-1 text-sm text-[#4E5D6C] dark:text-[#9AA8B6]">
              All income, expenses, transfers, and your daily calendar
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onOpenCsvImport && (
              <button
                type="button"
                onClick={onOpenCsvImport}
                aria-label="Import CSV"
                title="Import CSV"
                className="surface-card inline-flex min-h-[40px] px-3.5 items-center justify-center gap-1.5 rounded-2xl text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] hover:bg-[#F8F7FC] dark:hover:bg-[#1C192B] transition whitespace-nowrap shrink-0"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Import CSV</span>
              </button>
            )}
            <button
              type="button"
              onClick={onOpenQuickEntry}
              className="btn-primary inline-flex min-h-[40px] items-center gap-1.5 rounded-2xl px-4 text-sm font-medium transition whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              New Transaction
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between lg:justify-start gap-2 w-full">
          {/* List vs Cards view toggle */}
          <div
            role="group"
            aria-label="Transactions view mode"
            className="surface-recessed inline-flex shrink-0 rounded-2xl p-1"
          >
            <button
              type="button"
              onClick={() => handleSetTxViewMode('list')}
              aria-pressed={txViewMode === 'list'}
              className={`inline-flex h-8 items-center gap-1 rounded-xl px-3 text-xs font-semibold transition ${
                txViewMode === 'list'
                  ? 'bg-white dark:bg-[#262338] text-[#111820] dark:text-[#F1F5F9] shadow-xs'
                  : 'text-[#4E5D6C] dark:text-[#9AA8B6]'
              }`}
            >
              <List className="h-3.5 w-3.5" />
              <span>List</span>
            </button>
            <button
              type="button"
              onClick={() => handleSetTxViewMode('cards')}
              aria-pressed={txViewMode === 'cards'}
              className={`inline-flex h-8 items-center gap-1 rounded-xl px-3 text-xs font-semibold transition ${
                txViewMode === 'cards'
                  ? 'bg-white dark:bg-[#262338] text-[#111820] dark:text-[#F1F5F9] shadow-xs'
                  : 'text-[#4E5D6C] dark:text-[#9AA8B6]'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              <span>Cards</span>
            </button>
          </div>

          {/* Mobile compact icon cluster: Search · Calendar · Filters (zero vertical clutter) */}
          <div className="lg:hidden flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                triggerHaptic('selection');
                setMobileSearchOpen((prev) => {
                  const next = !prev;
                  if (next) {
                    window.setTimeout(() => searchInputRef.current?.focus(), 60);
                  }
                  return next;
                });
              }}
              aria-label={mobileSearchOpen ? 'Hide search' : 'Search transactions'}
              aria-expanded={mobileSearchOpen || Boolean(searchQuery)}
              className={`flex h-9 w-9 items-center justify-center rounded-xl border transition ${
                mobileSearchOpen || searchQuery
                  ? 'border-brand-ink bg-[#EFEBFD] dark:bg-[#241B47] text-brand-ink'
                  : 'border-[#E2E0EC] dark:border-[#262338] bg-white dark:bg-[#14121F] text-[#4E5D6C] dark:text-[#A99EC9]'
              }`}
            >
              <Search className="h-4 w-4" />
            </button>

            <div className="inline-flex items-center rounded-xl border border-[#E2E0EC] dark:border-[#262338] bg-white dark:bg-[#14121F] p-0.5">
              <button
                ref={mobileCalendarBtnRef}
                type="button"
                onClick={() => {
                  triggerHaptic('selection');
                  setShowMobileCalendar((v) => !v);
                }}
                aria-label={showMobileCalendar ? 'Hide calendar' : 'Show calendar'}
                aria-pressed={showMobileCalendar}
                aria-expanded={showMobileCalendar}
                className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
                  showMobileCalendar || selectedDate
                    ? 'bg-[#EFEBFD] dark:bg-[#241B47] text-brand-ink'
                    : 'text-[#4E5D6C] dark:text-[#A99EC9]'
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
                aria-label="Filter and sort transactions"
                className={`relative flex h-8 w-8 items-center justify-center rounded-lg transition ${
                  mobileFilterBadgeCount > 0
                    ? 'bg-[#EFEBFD] dark:bg-[#241B47] text-brand-ink'
                    : 'text-[#4E5D6C] dark:text-[#A99EC9]'
                }`}
              >
                <SlidersHorizontal className="h-4 w-4" />
                {mobileFilterBadgeCount > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-primary px-1 text-[9px] font-bold tabular-nums text-primary-foreground">
                    {mobileFilterBadgeCount}
                  </span>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Real-Time Search & Filter Toolbar */}
      <div className="space-y-2 sm:space-y-3">
        {/* Search bar: collapsed on mobile until Search icon is tapped; always visible on desktop */}
        <div
          className={`${
            mobileSearchOpen || searchQuery ? 'flex' : 'hidden lg:flex'
          } flex-col lg:flex-row lg:items-center gap-2`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 flex-1 min-w-0">
            <div className="relative flex-1 min-w-0">
              <Search className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#738291] dark:text-[#6E7E8F]" />
              <input
                ref={searchInputRef}
                type="text"
                dir="auto"
                value={searchQuery}
                onChange={(e) => {
                  const nextVal = e.target.value;
                  setSearchQuery(nextVal);
                  if (selectedDate && (searchField === 'date' || queryTargetsOtherMonth(nextVal, monthKey, searchField))) {
                    setSelectedDate(null);
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    e.stopPropagation();
                    if (searchQuery) setSearchQuery('');
                    else setMobileSearchOpen(false);
                  }
                }}
                aria-label="Search transactions by merchant, category, or date"
                placeholder={activeSearchOption.placeholder}
                className={`surface-card w-full min-h-[42px] sm:min-h-[44px] rounded-2xl ps-10 ${
                  searchQuery ? 'pe-20 sm:pe-28' : 'pe-12 sm:pe-24'
                } text-sm text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] dark:placeholder:text-[#6E7E8F] focus-visible:border-brand-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-ink/20 transition`}
              />
              <div className="absolute end-1.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
                {searchQuery ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      searchInputRef.current?.focus();
                    }}
                    aria-label="Clear search"
                    className="flex h-8 w-8 items-center justify-center rounded-xl text-[#738291] hover:bg-[#F1F0F6] dark:hover:bg-[#1C192B] hover:text-[#111820] dark:hover:text-[#F1F5F9] transition"
                  >
                    <X className="h-4 w-4" />
                  </button>
                ) : (
                  <kbd
                    aria-hidden="true"
                    className="pointer-events-none desktop-kbd-only items-center justify-center rounded-md border border-[#E2E0EC] dark:border-[#262338] bg-[#F7F7FA] dark:bg-[#0F0D18] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#738291] dark:text-[#6E7E8F]"
                  >
                    /
                  </kbd>
                )}

                {/* Quick exact-date picker trigger */}
                <DatePicker
                  variant="icon"
                  align="right"
                  clearable
                  ariaLabel="Pick a date to filter transactions"
                  activeIcon={searchField === 'date'}
                  value={/^\d{4}-\d{2}-\d{2}$/.test(searchQuery.trim()) ? searchQuery.trim() : ''}
                  onChange={(picked) => {
                    setSelectedDate(null);
                    setSearchQuery(picked);
                    if (picked && (searchField === 'merchant' || searchField === 'category')) {
                      setSearchField('date');
                    }
                  }}
                />
              </div>
            </div>

            {/* Desktop sorting dropdown (on mobile, lives cleanly inside Filters sheet) */}
            <div className="hidden lg:block w-auto shrink-0">
              <SelectDropdown
                variant="toolbar"
                ariaLabel="Sort transactions"
                value={sortBy}
                onChange={(val) => setSortBy(val as SortOption)}
                active={sortBy !== 'newest'}
                align="right"
                menuMinWidth={190}
                leadingIcon={
                  <ArrowUpDown
                    aria-hidden="true"
                    className={`h-3.5 w-3.5 ${
                      sortBy !== 'newest'
                        ? 'text-brand-ink'
                        : 'text-[#738291] dark:text-[#6E7E8F]'
                    }`}
                  />
                }
                options={SORT_OPTIONS.map((opt) => ({
                  value: opt.id,
                  label: opt.label,
                }))}
                className="w-auto justify-start min-h-[44px] rounded-2xl text-xs"
              />
            </div>
          </div>

          {/* Search-in field scope segmented control (always on desktop; reveals on mobile when searching) */}
          <div
            role="group"
            aria-label="Search field scope"
            className={`surface-recessed ${
              searchQuery.trim() || searchField !== 'all' ? 'grid' : 'hidden lg:inline-flex'
            } grid-cols-4 lg:inline-flex items-center rounded-2xl p-1 w-full lg:w-auto`}
          >
            {SEARCH_FIELD_OPTIONS.map((opt) => {
              const active = searchField === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    if (searchField !== opt.id) triggerHaptic('selection');
                    setSearchField(opt.id);
                    searchInputRef.current?.focus();
                  }}
                  aria-pressed={active}
                  className={`relative min-h-[34px] rounded-xl px-2.5 lg:px-3 text-xs font-medium transition-colors duration-150 whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-white dark:bg-[#262338] shadow-xs text-[#111820] dark:text-[#F1F5F9]'
                      : 'text-[#4E5D6C] dark:text-[#9AA8B6] hover:text-[#111820] dark:hover:text-[#F1F5F9]'
                  }`}
                >
                  <span className="relative z-10">{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Period Switcher (Today | 7 Days | Month | All) + Day/Month stepper + Desktop inline filters */}
        <div className="flex flex-col lg:flex-row lg:flex-wrap lg:items-center gap-2">
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 w-full lg:w-auto">
            {/* Period preset pills (defaults to Today, changeable anytime) */}
            <div
              role="group"
              aria-label="Ledger period"
              className="surface-card grid grid-cols-4 sm:inline-flex items-center rounded-2xl p-1 flex-1 sm:flex-initial"
            >
              {(
                [
                  {id: 'today', label: 'Today'},
                  {id: 'week', label: '7 Days'},
                  {id: 'month', label: 'Month'},
                  {id: 'all', label: 'All'},
                ] as const
              ).map((opt) => {
                const active = dateRangeMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleSetDateRangeMode(opt.id)}
                    aria-pressed={active}
                    className={`min-h-[32px] sm:min-h-[34px] rounded-xl px-2 sm:px-2.5 text-xs font-semibold transition whitespace-nowrap ${
                      active
                        ? 'bg-primary text-primary-foreground'
                        : 'text-[#4E5D6C] dark:text-[#9AA8B6]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            {/* Day stepper when in Today mode OR Month stepper when in Month mode */}
            {dateRangeMode === 'today' && (
              <div className="surface-card flex items-center justify-between rounded-2xl p-0.5 sm:p-1 shrink-0">
                <button
                  type="button"
                  onClick={() => handleDayShift(-1)}
                  aria-label="Previous day"
                  className="flex h-8 w-7 sm:w-8 items-center justify-center rounded-xl text-[#4E5D6C] dark:text-[#9AA8B6] hover:bg-[#F1F0F6] dark:hover:bg-[#1C192B] transition"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setFocusDayISO(todayISO)}
                  className="px-1.5 sm:px-2 text-xs font-semibold text-[#111820] dark:text-[#F1F5F9] whitespace-nowrap"
                >
                  {focusDayISO === todayISO
                    ? formatShortDate(focusDayISO)
                    : formatRelativeDate(focusDayISO) === 'Yesterday'
                      ? 'Yesterday'
                      : formatShortDate(focusDayISO)}
                </button>
                <button
                  type="button"
                  onClick={() => handleDayShift(1)}
                  aria-label="Next day"
                  className="flex h-8 w-7 sm:w-8 items-center justify-center rounded-xl text-[#4E5D6C] dark:text-[#9AA8B6] hover:bg-[#F1F0F6] dark:hover:bg-[#1C192B] transition"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {dateRangeMode === 'month' && (
              <div className="surface-card flex items-center justify-between rounded-2xl p-0.5 sm:p-1 shrink-0">
                <button
                  type="button"
                  onClick={() => handleMonthShift(-1)}
                  aria-label="Previous month"
                  className="flex h-8 w-7 sm:w-8 items-center justify-center rounded-xl text-[#4E5D6C] dark:text-[#9AA8B6] hover:bg-[#F1F0F6] dark:hover:bg-[#1C192B] transition"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <span className="px-1.5 sm:px-2 text-xs font-semibold text-[#111820] dark:text-[#F1F5F9] whitespace-nowrap">
                  {formatMonthLabel(monthKey, true)}
                </span>
                <button
                  type="button"
                  onClick={() => handleMonthShift(1)}
                  aria-label="Next month"
                  className="flex h-8 w-7 sm:w-8 items-center justify-center rounded-xl text-[#4E5D6C] dark:text-[#9AA8B6] hover:bg-[#F1F0F6] dark:hover:bg-[#1C192B] transition"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>

          {/* Desktop inline filter dropdowns */}
          <div className="hidden lg:flex lg:flex-wrap items-center gap-2 w-auto">
            <SelectDropdown
              variant="toolbar"
              ariaLabel="Filter by transaction type"
              value={typeFilter}
              onChange={(val) => setTypeFilter(val as TypeFilter)}
              active={typeFilter !== 'all'}
              menuMinWidth={165}
              options={[
                {value: 'all', label: 'All Types'},
                {value: 'expense', label: 'Expenses'},
                {value: 'income', label: 'Income'},
                {value: 'transfer', label: 'Transfers'},
              ]}
              className="min-h-[42px] rounded-2xl text-xs"
            />

            <SelectDropdown
              variant="toolbar"
              ariaLabel="Filter by category"
              value={categoryFilter}
              onChange={setCategoryFilter}
              active={categoryFilter !== 'all'}
              menuMinWidth={220}
              searchPlaceholder="Search categories…"
              options={buildCategorySelectOptions(categories, {
                allOptionLabel: 'All Categories',
                allOptionValue: 'all',
              })}
              className="min-h-[42px] rounded-2xl text-xs max-w-[200px]"
            />

            <SelectDropdown
              variant="toolbar"
              ariaLabel="Filter by account"
              value={accountFilter}
              onChange={setAccountFilter}
              active={accountFilter !== 'all'}
              menuMinWidth={240}
              searchable
              searchPlaceholder="Search accounts or cards…"
              groups={buildAccountSelectGroups({
                accounts,
                creditCards,
                includeSharedGrouping: false,
                emptyOptionLabel: 'All Accounts',
                emptyOptionValue: 'all',
              })}
              className="min-h-[42px] rounded-2xl text-xs max-w-[210px]"
            />

            {togetherSpace && (
              <SelectDropdown
                variant="toolbar"
                ariaLabel="Filter by workspace scope"
                value={scopeFilter}
                onChange={(val) => setScopeFilter(val as ScopeFilter)}
                active={scopeFilter !== 'all'}
                menuMinWidth={175}
                options={[
                  {value: 'all', label: 'Combined'},
                  {value: 'mine', label: 'Mine'},
                  {value: 'together', label: togetherSpace.name},
                ]}
                className="min-h-[42px] rounded-2xl text-xs"
              />
            )}

            {spaceMembers.length > 1 && (
              <SelectDropdown
                variant="toolbar"
                ariaLabel="Filter by member"
                value={memberFilter}
                onChange={setMemberFilter}
                active={memberFilter !== 'all'}
                menuMinWidth={195}
                options={[
                  {value: 'all', label: 'All Members'},
                  ...spaceMembers.map((m) => ({
                    value: m.uid,
                    label: m.isMe ? `${m.name} (You)` : m.name,
                  })),
                ]}
                className="min-h-[42px] rounded-2xl text-xs"
              />
            )}
          </div>
        </div>

        {/* Quiet live result count & active filter summary (hidden on mobile unless filtering) */}
        <div
          aria-live="polite"
          className={`${
            activeFilterSummary.length > 0 || hasActiveFilters ? 'flex' : 'hidden lg:flex'
          } flex-wrap items-center justify-between gap-2 px-0.5 text-xs text-[#738291] dark:text-[#6E7E8F]`}
        >
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="tabular-nums font-medium text-[#4E5D6C] dark:text-[#9AA8B6]">
              {visibleTransactions.length}
              {visibleTransactions.length !== baseRangeCount ? ` of ${baseRangeCount}` : ''}{' '}
              {visibleTransactions.length === 1 ? 'transaction' : 'transactions'}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {effectiveAllDates
                ? autoExpandAllDates
                  ? 'All dates (auto)'
                  : 'All dates'
                : dateRangeMode === 'today'
                  ? focusDayISO === todayISO
                    ? `Today · ${formatShortDate(focusDayISO)}`
                    : formatDayHeading(focusDayISO)
                  : dateRangeMode === 'week'
                    ? 'Last 7 days'
                    : formatMonthLabel(monthKey)}
            </span>
            {activeFilterSummary.map((summaryItem, i) => (
              <React.Fragment key={`${summaryItem}_${i}`}>
                <span aria-hidden="true">·</span>
                <span className="text-[#4E5D6C] dark:text-[#9AA8B6]">{summaryItem}</span>
              </React.Fragment>
            ))}
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearAllFilters}
              className="inline-flex min-h-[32px] items-center gap-1 rounded-xl px-2 text-xs font-medium text-brand-ink hover:underline whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3 w-3" />
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Compact 1-Row Mobile KPI Strip (only shown when entries exist in current view) */}
      {visibleTransactions.length > 0 && (
        <div className="sm:hidden surface-card rounded-2xl grid grid-cols-3 divide-x divide-[#15102A]/[0.06] dark:divide-white/[0.06] px-1 py-2">
          <div className="px-2 min-w-0">
            <p className="text-[10px] font-medium text-[#738291] dark:text-[#8A99A8] truncate">Net</p>
            <p
              className={`mt-0.5 text-xs font-bold tabular-nums truncate ${
                kpis.net >= 0
                  ? 'text-[#1F7A5A] dark:text-[#4ADEA8]'
                  : 'text-[#C84050] dark:text-[#F87D8A]'
              }`}
            >
              {formatCurrency(kpis.net, currency, {
                signed: true,
                compact: Math.abs(kpis.net) >= 10_000,
                masked: privacyMode,
              })}
            </p>
          </div>
          <div className="px-2 min-w-0">
            <p className="text-[10px] font-medium text-[#738291] dark:text-[#8A99A8] truncate">Income</p>
            <p className="mt-0.5 text-xs font-bold tabular-nums truncate text-[#1F7A5A] dark:text-[#4ADEA8]">
              {formatCurrency(kpis.income, currency, {
                compact: Math.abs(kpis.income) >= 10_000,
                masked: privacyMode,
              })}
            </p>
          </div>
          <div className="px-2 min-w-0">
            <p className="text-[10px] font-medium text-[#738291] dark:text-[#8A99A8] truncate">Expenses</p>
            <p className="mt-0.5 text-xs font-bold tabular-nums truncate text-[#C84050] dark:text-[#F87D8A]">
              {formatCurrency(kpis.expenses, currency, {
                compact: Math.abs(kpis.expenses) >= 10_000,
                masked: privacyMode,
              })}
            </p>
          </div>
        </div>
      )}

      {/* Desktop 3-Card KPI Strip */}
      <div className="hidden sm:grid sm:grid-cols-3 gap-4">
        <div className="col-span-2 sm:col-span-1 surface-hero rounded-[28px] p-4 sm:p-5">
          <p className="text-xs font-medium text-[#738291] dark:text-[#6E7E8F]">Net Cash Flow</p>
          <p
            title={formatCurrency(kpis.net, currency, {signed: true, masked: privacyMode})}
            className={`mt-1.5 text-[clamp(1.125rem,5.4vw,1.5rem)] sm:text-2xl font-semibold tracking-[-0.025em] tabular-nums break-words ${
              kpis.net >= 0
                ? 'text-[#1F7A5A] dark:text-[#4ADEA8]'
                : 'text-[#C84050] dark:text-[#F87D8A]'
            }`}
          >
            {formatCurrency(kpis.net, currency, {signed: true, masked: privacyMode})}
          </p>
        </div>

        <div className="surface-card rounded-[24px] p-4 sm:p-5">
          <p className="text-xs font-medium text-[#738291] dark:text-[#6E7E8F]">Income</p>
          <p
            title={formatCurrency(kpis.income, currency, {masked: privacyMode})}
            className="mt-1.5 text-[clamp(1rem,4.8vw,1.25rem)] sm:text-2xl font-semibold tracking-[-0.02em] tabular-nums text-[#1F7A5A] dark:text-[#4ADEA8]"
          >
            <span className="sm:hidden">
              {formatCurrency(kpis.income, currency, {
                compact: Math.abs(kpis.income) >= 100_000,
                masked: privacyMode,
              })}
            </span>
            <span className="hidden sm:inline">
              {formatCurrency(kpis.income, currency, {masked: privacyMode})}
            </span>
          </p>
        </div>

        <div className="surface-card rounded-[24px] p-4 sm:p-5">
          <p className="text-xs font-medium text-[#738291] dark:text-[#6E7E8F]">Expenses</p>
          <p
            title={formatCurrency(kpis.expenses, currency, {masked: privacyMode})}
            className="mt-1.5 text-[clamp(1rem,4.8vw,1.25rem)] sm:text-2xl font-semibold tracking-[-0.02em] tabular-nums text-[#C84050] dark:text-[#F87D8A]"
          >
            <span className="sm:hidden">
              {formatCurrency(kpis.expenses, currency, {
                compact: Math.abs(kpis.expenses) >= 100_000,
                masked: privacyMode,
              })}
            </span>
            <span className="hidden sm:inline">
              {formatCurrency(kpis.expenses, currency, {masked: privacyMode})}
            </span>
          </p>
        </div>
      </div>

      {/* Mobile collapsible calendar */}
      {showMobileCalendar && (
        <div ref={mobileCalendarPanelRef} className="lg:hidden">
          {renderCalendarCard()}
        </div>
      )}

      {/* Main Split: Day-grouped Ledger + Monthly Calendar */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-4">
          {sortedTransactions.length === 0 ? (
            <div className="surface-card rounded-2xl sm:rounded-[28px] p-6 sm:p-10 text-center">
              <div className="icon-squircle mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-[#EFEBFD] dark:bg-[#231B42] text-brand-ink">
                <Search className="h-5 w-5" />
              </div>
              <p className="mt-3 text-sm sm:text-base font-semibold text-[#111820] dark:text-[#F1F5F9]">
                {hasActiveFilters
                  ? 'No transactions match your filters'
                  : dateRangeMode === 'today'
                    ? focusDayISO === todayISO
                      ? 'No transactions logged today yet'
                      : `No transactions on ${formatShortDate(focusDayISO)}`
                    : dateRangeMode === 'week'
                      ? 'No transactions in the last 7 days'
                      : `No transactions in ${formatMonthLabel(monthKey)}`}
              </p>
              <p className="mt-1 text-xs sm:text-sm text-[#4E5D6C] dark:text-[#9AA8B6]">
                {hasActiveFilters ? (
                  'Try adjusting your search keywords or switching to This Month / All.'
                ) : (
                  <>
                    <span className="desktop-inline-only">
                      Press N or click New Transaction to log an expense, income, or transfer.
                    </span>
                    <span className="touch-inline-only">
                      Tap + below to log an entry, or view recent days.
                    </span>
                  </>
                )}
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                {dateRangeMode === 'today' && thisMonthFilteredCount > 0 && (
                  <button
                    type="button"
                    onClick={() => handleSetDateRangeMode('month')}
                    className="surface-card inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold text-brand-ink transition whitespace-nowrap shrink-0"
                  >
                    View This Month ({thisMonthFilteredCount})
                  </button>
                )}
                {dateRangeMode === 'today' && (
                  <button
                    type="button"
                    onClick={() => handleDayShift(-1)}
                    className="surface-card inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] transition whitespace-nowrap shrink-0"
                  >
                    Yesterday
                  </button>
                )}
                {!effectiveAllDates && allDatesFiltered.length > 0 && dateRangeMode !== 'today' && (
                  <button
                    type="button"
                    onClick={() => handleSetDateRangeMode('all')}
                    className="btn-primary inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-medium transition whitespace-nowrap shrink-0"
                  >
                    Show {allDatesFiltered.length}{' '}
                    {allDatesFiltered.length === 1 ? 'match' : 'matches'} across all dates
                  </button>
                )}
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={clearAllFilters}
                    className="surface-card inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-medium text-[#111820] dark:text-[#F1F5F9] transition whitespace-nowrap shrink-0"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Reset filters
                  </button>
                )}
                {!hasActiveFilters && (
                  <button
                    type="button"
                    onClick={onOpenQuickEntry}
                    className="btn-primary inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition whitespace-nowrap shrink-0"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    New Entry
                  </button>
                )}
              </div>
            </div>
          ) : (() => {
            const highlightDate =
              (searchField === 'all' || searchField === 'date') && queryTokens.length > 0;

            const renderTransactionRow = (
              tx: Transaction,
              showExplicitDate: boolean,
              timelinePos?: {isFirst: boolean; isLast: boolean; sameTimeAsPrev?: boolean}
            ) => {
              const cat = categoryMap.get(tx.categoryId);
              const fromAcc = tx.accountId ? accountMap.get(tx.accountId) : undefined;
              const toAcc = tx.toAccountId ? accountMap.get(tx.toAccountId) : undefined;
              const displayCategoryName = cat?.name || tx.categoryName;
              const displayAccountName = fromAcc?.name || tx.accountName || '';
              const displayToAccountName = toAcc?.name || tx.toAccountName || '';

              const tone = cat ? CATEGORY_COLOR_META[cat.color] : CATEGORY_COLOR_META.slate;
              const txCurr = tx.currency ?? currency;
              const isTransfer = tx.type === 'transfer';
              const isReconciliation = Boolean(tx.isReconciliation);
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
              const actorName =
                tx.loggedByName ||
                (user && tx.ownerId === user.uid ? 'You' : 'Member');
              const isOwned = !user || tx.ownerId === user.uid;

              const highlightMerchant =
                (searchField === 'all' || searchField === 'merchant') &&
                queryTokens.length > 0;
              const highlightCategory =
                (searchField === 'all' || searchField === 'category') &&
                queryTokens.length > 0;
              const highlightAccount = searchField === 'all' && queryTokens.length > 0;
              const highlightNote = searchField === 'all' && queryTokens.length > 0;
              const highlightTags = searchField === 'all' && queryTokens.length > 0;

              const metaTitle = isTransfer
                ? `${displayAccountName || 'Account'} → ${displayToAccountName || 'Account'}`
                : [
                    displayCategoryName,
                    displayAccountName,
                    tx.scope === 'together' && togetherSpace ? togetherSpace.name : null,
                    (tx.tags ?? []).length > 0 ? (tx.tags ?? []).map((t) => `#${t}`).join(' · ') : null,
                  ]
                    .filter(Boolean)
                    .join(' · ');

              // Card ("Boxes") view: connected vertical timeline rail + floating card with account pill under amount & overflow menu
              if (txViewMode === 'cards') {
                const rowKey = `${tx.scope ?? 'mine'}_${tx.id}`;
                const menuOpen = openCardMenuId === rowKey;
                const rawTimeAboveCard = txTimeLabel
                  ? showExplicitDate
                    ? `${formatShortDate(tx.date)} · ${txTimeLabel}`
                    : txTimeLabel
                  : showExplicitDate
                    ? formatShortDate(tx.date)
                    : '';
                const timeAboveCard = timelinePos?.sameTimeAsPrev ? '' : rawTimeAboveCard;
                const showCategoryLine =
                  !isTransfer &&
                  displayCategoryName &&
                  displayCategoryName.trim().toLowerCase() !== tx.merchant.trim().toLowerCase();

                return (
                  <div
                    key={rowKey}
                    className={`relative grid grid-cols-[14px_1fr] gap-2 ${
                      timelinePos?.isLast ? 'pb-0' : 'pb-2.5'
                    }`}
                  >
                    {/* Connected vertical timeline line & colored status dot */}
                    <div className="relative flex justify-center">
                      {!(timelinePos?.isFirst && timelinePos?.isLast) && (
                        <span
                          aria-hidden="true"
                          className={`absolute left-1/2 -translate-x-1/2 w-[1.5px] bg-[#15102A]/[0.09] dark:bg-white/[0.10] ${
                            timelinePos?.isFirst
                              ? timeAboveCard
                                ? 'top-[2.75rem] bottom-0'
                                : 'top-[1.75rem] bottom-0'
                              : timelinePos?.isLast
                                ? timeAboveCard
                                  ? 'top-0 h-[2.75rem]'
                                  : 'top-0 h-[1.75rem]'
                                : 'inset-y-0'
                          }`}
                        />
                      )}
                      <span
                        aria-hidden="true"
                        className={`relative z-10 ${
                          timeAboveCard ? 'mt-[2.5rem]' : 'mt-[1.5rem]'
                        } h-2 w-2 rounded-full ring-[3px] ring-[#F7F7FA] dark:ring-[#0C0B12] ${
                          isReconciliation
                            ? 'bg-brand-ink'
                            : isIncome
                              ? 'bg-[#1F7A5A] dark:bg-[#4ADEA8]'
                              : isTransfer
                                ? 'bg-[#2563A8] dark:bg-[#75B4F8]'
                                : 'bg-[#C84050] dark:bg-[#F87D8A]'
                        }`}
                      />
                    </div>

                    {/* Right side: subtle clock timestamp + floating transaction card */}
                    <div className="min-w-0 space-y-1">
                      {timeAboveCard && (
                        <p className="px-0.5 text-[11px] font-medium tabular-nums text-[#738291] dark:text-[#8A99A8]">
                          {timeAboveCard}
                        </p>
                      )}
                      <SwipeableTxRow
                        disabled={!isOwned}
                        roundedClass="rounded-2xl"
                        allowOverflow={menuOpen}
                        onDuplicate={() => void handleQuickDuplicate(tx)}
                        onDelete={() => void handleQuickDelete(tx)}
                      >
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() => {
                          setOpenCardMenuId(null);
                          setEditingTx(tx);
                          setTxModalOpen(true);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setEditingTx(tx);
                            setTxModalOpen(true);
                          }
                        }}
                        className="relative surface-card rounded-2xl px-3 py-2.5 flex items-center justify-between gap-2 cursor-pointer hover:border-brand-ink/35 active:scale-[0.995] transition"
                      >
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          {!isReconciliation && !isTransfer && resolveMerchantBrand(tx.merchant) ? (
                            <MerchantLogo name={tx.merchant} color={cat?.color ?? 'slate'} size="sm" />
                          ) : (
                            <div
                              className={`icon-squircle h-9 w-9 rounded-xl flex shrink-0 items-center justify-center ${
                                isReconciliation
                                  ? 'bg-[#EFEBFD] dark:bg-[#231B42] text-brand-ink'
                                  : isTransfer
                                    ? 'bg-[#EBF3FB] dark:bg-[#16293B] text-[#2563A8] dark:text-[#75B4F8]'
                                    : isIncome
                                      ? 'bg-[#EAF5F0] dark:bg-[#132C23] text-[#1F7A5A] dark:text-[#4ADEA8]'
                                      : `${tone.bg} ${tone.text}`
                              }`}
                            >
                              {isReconciliation ? (
                                <Scale className="h-4 w-4" weight="duotone" />
                              ) : isTransfer ? (
                                <ArrowLeftRight className="h-4 w-4" weight="duotone" />
                              ) : (
                                <CategoryIcon icon={cat?.icon ?? 'layers'} className="h-4 w-4" />
                              )}
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <p
                              dir="auto"
                              className="truncate text-[13px] sm:text-sm font-semibold text-[#111820] dark:text-[#F1F5F9]"
                            >
                              <HighlightText text={tx.merchant} tokens={queryTokens} active={highlightMerchant} />
                            </p>
                            {(showCategoryLine || txCashback > 0) && (
                              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[#738291] dark:text-[#8A99A8]">
                                {showCategoryLine && (
                                  <span className="truncate">
                                    <HighlightText
                                      text={displayCategoryName}
                                      tokens={queryTokens}
                                      active={highlightCategory}
                                    />
                                  </span>
                                )}
                                {txCashback > 0 && (
                                  <span className="inline-flex items-center gap-0.5 rounded-md bg-[#EAF5F0] dark:bg-[#132C23] px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-[#1F7A5A] dark:text-[#4ADEA8]">
                                    <Gift className="h-2.5 w-2.5" />+
                                    {formatCurrency(txCashback, txCurr, {masked: privacyMode})}
                                  </span>
                                )}
                              </div>
                            )}
                            {tx.note && (
                              <p className="mt-0.5 truncate text-[11px] text-[#4E5D6C] dark:text-[#9AA8B6]">
                                <HighlightText text={tx.note} tokens={queryTokens} active={highlightNote} />
                              </p>
                            )}
                          </div>
                        </div>

                        {/* Right column: Amount + neat Account pill right below it + clean ⋮ overflow trigger */}
                        <div className="flex items-center gap-1 shrink-0">
                          <div className="flex flex-col items-end gap-0.5">
                            <p
                              className={`text-[13px] sm:text-sm font-bold tabular-nums leading-tight ${
                                isReconciliation
                                  ? 'text-[#4E5D6C] dark:text-[#9AA8B6]'
                                  : isIncome
                                    ? 'text-[#1F7A5A] dark:text-[#4ADEA8]'
                                    : isTransfer
                                      ? 'text-[#111820] dark:text-[#F1F5F9]'
                                      : 'text-[#C84050] dark:text-[#F87D8A]'
                              }`}
                            >
                              {isIncome ? '+' : isTransfer ? '' : '−'}
                              {formatCurrency(tx.amount, txCurr, {masked: privacyMode})}
                            </p>
                            {displayAccountName && (
                              <span className="inline-flex max-w-[116px] items-center gap-1 rounded-md bg-[#F1F0F6] dark:bg-[#1C192B] px-1.5 py-0.5 text-[10px] font-medium text-[#4E5D6C] dark:text-[#A99EC9]">
                                <Wallet className="h-2.5 w-2.5 shrink-0 opacity-70" />
                                <span className="truncate">
                                  {isTransfer
                                    ? `${displayAccountName} → ${displayToAccountName || 'Acct'}`
                                    : displayAccountName}
                                </span>
                              </span>
                            )}
                            {txFee > 0 && (
                              <p className="text-[10px] tabular-nums text-[#738291] dark:text-[#6E7E8F]">
                                +{formatCurrency(txFee, txCurr, {masked: privacyMode})} fee
                              </p>
                            )}
                          </div>

                          {isOwned && (
                            <div className="relative" data-no-swipe="true">
                              <button
                                type="button"
                                aria-label={`More actions for ${tx.merchant}`}
                                aria-expanded={menuOpen}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  triggerHaptic('selection');
                                  setOpenCardMenuId((prev) => (prev === rowKey ? null : rowKey));
                                }}
                                className="flex h-7 w-7 items-center justify-center rounded-lg text-[#738291] dark:text-[#8A99A8] hover:bg-[#EFEBFD] hover:text-brand-ink dark:hover:bg-[#231B42] transition"
                              >
                                <MoreVertical className="h-4 w-4" />
                              </button>
                              {menuOpen && (
                                <div
                                  role="menu"
                                  onClick={(e) => e.stopPropagation()}
                                  className="absolute right-0 top-8 z-30 min-w-[148px] rounded-xl border border-[#DDD5FE] dark:border-[#372B63] bg-white dark:bg-[#19152B] p-1 shadow-lg"
                                >
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={(e) => {
                                      setOpenCardMenuId(null);
                                      void handleQuickDuplicate(tx, e);
                                    }}
                                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[#111820] dark:text-[#F1F5F9] hover:bg-[#EFEBFD] dark:hover:bg-[#241B47] transition"
                                  >
                                    <Copy className="h-3.5 w-3.5 text-brand-ink" />
                                    Duplicate today
                                  </button>
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={(e) => {
                                      setOpenCardMenuId(null);
                                      void handleQuickDelete(tx, e);
                                    }}
                                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[#C84050] dark:text-[#F87D8A] hover:bg-[#FCEEEF] dark:hover:bg-[#351820] transition"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                    Delete (Undo)
                                  </button>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                      </SwipeableTxRow>
                    </div>
                  </div>
                );
              }

              // List view: crisp compact rows with exact time & cashback pill + native swipe gestures
              return (
                <SwipeableTxRow
                  key={`${tx.scope ?? 'mine'}_${tx.id}`}
                  disabled={!isOwned}
                  roundedClass="rounded-none"
                  onDuplicate={() => void handleQuickDuplicate(tx)}
                  onDelete={() => void handleQuickDelete(tx)}
                >
                <button
                  type="button"
                  onClick={() => {
                    setEditingTx(tx);
                    setTxModalOpen(true);
                  }}
                  className="flex w-full min-h-[48px] items-center justify-between gap-2.5 bg-white dark:bg-[#14121F] px-3.5 sm:px-4 py-2 text-left hover:bg-[#F8F7FC] dark:hover:bg-[#1C192B] active:bg-[#F1F0F6] dark:active:bg-[#242038] transition"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {!isReconciliation && !isTransfer && resolveMerchantBrand(tx.merchant) ? (
                      <MerchantLogo
                        name={tx.merchant}
                        color={cat?.color ?? 'slate'}
                        size="xs"
                        className="h-8 w-8 rounded-xl"
                      />
                    ) : (
                      <div
                        className={`icon-squircle h-8 w-8 rounded-xl flex shrink-0 items-center justify-center ${
                          isReconciliation
                            ? 'bg-[#E6E6FA] dark:bg-[#21203B] text-brand-ink'
                            : isTransfer
                              ? 'bg-[#EBF3FB] dark:bg-[#16293B] text-[#2563A8] dark:text-[#75B4F8]'
                              : isIncome
                                ? 'bg-[#EAF5F0] dark:bg-[#132C23] text-[#1F7A5A] dark:text-[#4ADEA8]'
                                : `${tone.bg} ${tone.text}`
                        }`}
                      >
                        {isReconciliation ? (
                          <Scale className="h-3.5 w-3.5" weight="duotone" />
                        ) : isTransfer ? (
                          <ArrowLeftRight className="h-3.5 w-3.5" weight="duotone" />
                        ) : (
                          <CategoryIcon icon={cat?.icon ?? 'layers'} className="h-3.5 w-3.5" />
                        )}
                      </div>
                    )}

                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <p
                          dir="auto"
                          title={tx.merchant}
                          className="truncate text-[13px] font-medium text-[#111820] dark:text-[#F1F5F9]"
                        >
                          <HighlightText
                            text={tx.merchant}
                            tokens={queryTokens}
                            active={highlightMerchant}
                          />
                        </p>
                        {isReconciliation && (
                          <span className="shrink-0 rounded-md bg-[#E6E6FA] dark:bg-[#21203B] px-1.5 py-0.5 text-[10px] font-medium text-brand-ink">
                            Adj
                          </span>
                        )}
                        {txCashback > 0 && (
                          <span className="shrink-0 rounded-md bg-[#EAF5F0] dark:bg-[#132C23] px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-[#1F7A5A] dark:text-[#4ADEA8]">
                            +{formatCurrency(txCashback, txCurr, {masked: privacyMode})} CB
                          </span>
                        )}
                      </div>
                      <p
                        title={metaTitle}
                        className="mt-0.5 truncate text-[11px] text-[#738291] dark:text-[#6E7E8F]"
                      >
                        {isTransfer ? (
                          <>
                            <HighlightText
                              text={displayAccountName || 'Account'}
                              tokens={queryTokens}
                              active={highlightAccount}
                            />
                            {' → '}
                            <HighlightText
                              text={displayToAccountName || 'Account'}
                              tokens={queryTokens}
                              active={highlightAccount}
                            />
                          </>
                        ) : (
                          <>
                            {displayCategoryName && (
                              <HighlightText
                                text={displayCategoryName}
                                tokens={queryTokens}
                                active={highlightCategory}
                              />
                            )}
                            {displayAccountName && (
                              <>
                                {displayCategoryName ? ' · ' : ''}
                                <HighlightText
                                  text={displayAccountName}
                                  tokens={queryTokens}
                                  active={highlightAccount}
                                />
                              </>
                            )}
                            {tx.scope === 'together' && togetherSpace && (
                              <>{` · ${togetherSpace.name}`}</>
                            )}
                            {(tx.tags ?? []).length > 0 && (
                              <>
                                {' · '}
                                <HighlightText
                                  text={(tx.tags ?? []).map((t) => `#${t}`).join(' · ')}
                                  tokens={queryTokens}
                                  active={highlightTags}
                                />
                              </>
                            )}
                          </>
                        )}
                      </p>
                    </div>
                  </div>

                  <div className="shrink-0 text-right">
                    <p
                      className={`text-[13px] font-semibold tabular-nums ${
                        isReconciliation
                          ? 'text-[#4E5D6C] dark:text-[#9AA8B6]'
                          : isIncome
                            ? 'text-[#1F7A5A] dark:text-[#4ADEA8]'
                            : isTransfer
                              ? 'text-[#111820] dark:text-[#F1F5F9]'
                              : 'text-[#C84050] dark:text-[#F87D8A]'
                      }`}
                    >
                      {isIncome ? '+' : isTransfer ? '' : '−'}
                      {formatCurrency(tx.amount, txCurr, {masked: privacyMode})}
                    </p>
                    {txFee > 0 && (
                      <p className="text-[10px] tabular-nums text-[#738291] dark:text-[#6E7E8F]">
                        +{formatCurrency(txFee, txCurr, {masked: privacyMode})} fee
                      </p>
                    )}
                    <div className="mt-0.5 flex items-center justify-end gap-1 text-[10px] tabular-nums text-[#738291] dark:text-[#6E7E8F]">
                      {spaceMembers.length > 1 && (
                        <span
                          title={actorName}
                          className={`inline-flex h-4 w-4 items-center justify-center rounded-full text-[9px] font-semibold ${getAvatarColorClass(actorName)}`}
                        >
                          {getInitials(actorName)}
                        </span>
                      )}
                      <span>
                        <HighlightText
                          text={
                            showExplicitDate
                              ? txTimeLabel
                                ? `${formatShortDate(tx.date)} · ${txTimeLabel}`
                                : formatShortDate(tx.date)
                              : txTimeLabel || formatShortDate(tx.date)
                          }
                          tokens={queryTokens}
                          active={highlightDate}
                        />
                      </span>
                    </div>
                  </div>
                </button>
                </SwipeableTxRow>
              );
            };

            const remainingCount = sortedTransactions.length - paginatedTransactions.length;
            const loadMoreFooter = remainingCount > 0 && (
              <div className="surface-card rounded-[24px] px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs tabular-nums text-[#738291] dark:text-[#6E7E8F]">
                  Showing {paginatedTransactions.length} of {sortedTransactions.length}
                </span>
                <button
                  type="button"
                  onClick={() => setVisibleLimit((prev) => prev + TX_PAGE_SIZE)}
                  className="btn-primary inline-flex min-h-[38px] items-center justify-center rounded-xl px-4 text-xs font-medium transition"
                >
                  Show {Math.min(TX_PAGE_SIZE, remainingCount)} more
                </button>
              </div>
            );

            if (isAmountSort) {
              return (
                <>
                  {txViewMode === 'cards' ? (
                    <div>
                      {paginatedTransactions.map((tx, idx) => {
                        const prev = idx > 0 ? paginatedTransactions[idx - 1] : null;
                        const curTime = formatTimeLabel(tx.time, tx.createdAt);
                        const prevTime = prev ? formatTimeLabel(prev.time, prev.createdAt) : '';
                        const sameTimeAsPrev = Boolean(
                          prev && prev.date === tx.date && curTime && curTime === prevTime
                        );
                        return renderTransactionRow(tx, true, {
                          isFirst: idx === 0,
                          isLast: idx === paginatedTransactions.length - 1,
                          sameTimeAsPrev,
                        });
                      })}
                    </div>
                  ) : (
                    <div className="surface-card rounded-2xl sm:rounded-[28px] overflow-hidden">
                      <div className="flex items-center justify-between gap-2 px-4 py-2.5 border-b border-[#111820]/[0.06] dark:border-white/[0.06] bg-[#F8F7FC] dark:bg-[#0F0D18]">
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#4E5D6C] dark:text-[#9AA8B6]">
                          <ArrowUpDown className="h-3.5 w-3.5 text-brand-ink" />
                          {sortBy === 'amount_desc'
                            ? 'Sorted by Highest Amount'
                            : 'Sorted by Lowest Amount'}
                        </span>
                        <span className="text-xs font-medium tabular-nums text-[#738291] dark:text-[#6E7E8F]">
                          {sortedTransactions.length}{' '}
                          {sortedTransactions.length === 1 ? 'item' : 'items'}
                        </span>
                      </div>
                      <div className="list-inset-compact">
                        {paginatedTransactions.map((tx) => renderTransactionRow(tx, true))}
                      </div>
                    </div>
                  )}
                  {loadMoreFooter}
                </>
              );
            }

            return (
              <>
                {dayGroups.map((group) => {
                  const isCollapsed = Boolean(collapsedDays[group.date]);
                  const relHeading = formatRelativeDate(group.date);
                  const primaryDayLabel =
                    relHeading === 'Today' || relHeading === 'Yesterday'
                      ? relHeading
                      : formatDayHeading(group.date);
                  const subDayLabel =
                    relHeading === 'Today' || relHeading === 'Yesterday'
                      ? formatDayHeading(group.date)
                      : null;

                  const dayHeaderBar = (
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic('selection');
                        setCollapsedDays((prev) => ({...prev, [group.date]: !prev[group.date]}));
                      }}
                      aria-expanded={!isCollapsed}
                      className={`no-press flex w-full items-center justify-between gap-2 text-left ${
                        txViewMode === 'cards'
                          ? 'px-1 py-1.5'
                          : 'px-3.5 sm:px-4 py-2.5 border-b border-[#111820]/[0.06] dark:border-white/[0.06] bg-[#F8F7FC] dark:bg-[#0F0D18]'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <ChevronDown
                          className={`h-3.5 w-3.5 shrink-0 text-[#738291] transition-transform duration-150 ${
                            isCollapsed ? '-rotate-90' : ''
                          }`}
                        />
                        <div className="min-w-0">
                          <span className="block text-xs sm:text-sm font-bold text-[#111820] dark:text-[#F1F5F9] truncate">
                            <HighlightText
                              text={primaryDayLabel}
                              tokens={queryTokens}
                              active={highlightDate}
                            />
                          </span>
                          {subDayLabel && (
                            <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#738291] dark:text-[#8A99A8]">
                              {subDayLabel}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Split Negative & Positive Day Pills */}
                      <div className="flex items-center gap-1.5 shrink-0">
                        {group.expense > 0 && (
                          <span className="rounded-lg bg-[#FCEEEF] dark:bg-[#3A1921] px-2 py-0.5 text-[11px] font-bold tabular-nums text-[#C84050] dark:text-[#F87D8A]">
                            −{formatCurrency(group.expense, currency, {
                              compact: group.expense >= 100_000,
                              masked: privacyMode,
                            })}
                          </span>
                        )}
                        {group.income > 0 && (
                          <span className="rounded-lg bg-[#EAF5F0] dark:bg-[#132C23] px-2 py-0.5 text-[11px] font-bold tabular-nums text-[#1F7A5A] dark:text-[#4ADEA8]">
                            +{formatCurrency(group.income, currency, {
                              compact: group.income >= 100_000,
                              masked: privacyMode,
                            })}
                          </span>
                        )}
                        {group.expense === 0 && group.income === 0 && (
                          <span className="rounded-lg bg-[#F1F0F6] dark:bg-[#1C192B] px-2 py-0.5 text-[11px] font-semibold text-[#738291]">
                            Transfer
                          </span>
                        )}
                      </div>
                    </button>
                  );

                  if (txViewMode === 'cards') {
                    return (
                      <div key={group.date} className="space-y-1.5">
                        {dayHeaderBar}
                        {!isCollapsed && (
                          <div className="pl-0.5">
                            {group.items.map((tx, idx) => {
                              const prev = idx > 0 ? group.items[idx - 1] : null;
                              const curTime = formatTimeLabel(tx.time, tx.createdAt);
                              const prevTime = prev ? formatTimeLabel(prev.time, prev.createdAt) : '';
                              const sameTimeAsPrev = Boolean(curTime && curTime === prevTime);
                              return renderTransactionRow(tx, false, {
                                isFirst: idx === 0,
                                isLast: idx === group.items.length - 1,
                                sameTimeAsPrev,
                              });
                            })}
                          </div>
                        )}
                      </div>
                    );
                  }

                  return (
                    <div
                      key={group.date}
                      className="surface-card rounded-2xl sm:rounded-[28px] overflow-hidden"
                    >
                      {dayHeaderBar}
                      {!isCollapsed && (
                        <div className="list-inset-compact">
                          {group.items.map((tx) => renderTransactionRow(tx, false))}
                        </div>
                      )}
                    </div>
                  );
                })}
                {loadMoreFooter}
              </>
            );
          })()}
        </div>

        {/* Sticky Desktop Cashflow Calendar */}
        <div className="hidden lg:block lg:col-span-5 lg:sticky lg:top-6">
          {renderCalendarCard()}
        </div>
      </div>

      {/* Mobile Filters & Sort Bottom Sheet */}
      <SheetModal
        open={mobileFiltersOpen}
        onClose={() => setMobileFiltersOpen(false)}
        title="Filter & Sort"
        subtitle="Narrow by type, sort order, category, account, or space"
        footer={
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                clearAllFilters();
                setMobileFiltersOpen(false);
              }}
              className="min-h-[44px] rounded-2xl border border-[#E2E0EC] dark:border-[#262338] px-4 text-sm font-medium text-[#4E5D6C] dark:text-[#9AA8B6] hover:bg-[#F1F0F6] dark:hover:bg-[#1C192B] transition"
            >
              Reset
            </button>
            <button
              type="button"
              onClick={() => setMobileFiltersOpen(false)}
              className="btn-primary flex-1 min-h-[44px] rounded-2xl px-5 text-sm font-medium transition"
            >
              Show {visibleTransactions.length}{' '}
              {visibleTransactions.length === 1 ? 'transaction' : 'transactions'}
            </button>
          </div>
        }
      >
        <div className="space-y-4">
          {/* Type Filter */}
          <div>
            <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
              Transaction Type
            </label>
            <div className="grid grid-cols-4 gap-1.5 rounded-2xl surface-recessed p-1">
              {(
                [
                  {id: 'all', label: 'All'},
                  {id: 'expense', label: 'Expenses'},
                  {id: 'income', label: 'Income'},
                  {id: 'transfer', label: 'Transfers'},
                ] as const
              ).map((chip) => {
                const active = typeFilter === chip.id;
                return (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => {
                      if (typeFilter !== chip.id) triggerHaptic('selection');
                      setTypeFilter(chip.id);
                    }}
                    className={`min-h-[36px] rounded-xl text-xs font-semibold transition ${
                      active
                        ? 'bg-white dark:bg-[#262338] shadow-xs text-[#111820] dark:text-[#F1F5F9]'
                        : 'text-[#4E5D6C] dark:text-[#9AA8B6]'
                    }`}
                  >
                    {chip.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Sort Order */}
          <div>
            <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
              Sort By
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              {SORT_OPTIONS.map((opt) => {
                const active = sortBy === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      triggerHaptic('selection');
                      setSortBy(opt.id);
                    }}
                    className={`min-h-[38px] rounded-xl border px-3 text-xs font-semibold transition ${
                      active
                        ? 'border-brand-ink bg-[#EFEBFD] dark:bg-[#241B47] text-brand-ink'
                        : 'border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] text-[#4E5D6C] dark:text-[#9AA8B6]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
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
              searchPlaceholder="Search categories…"
              options={buildCategorySelectOptions(categories, {
                allOptionLabel: 'All Categories',
                allOptionValue: 'all',
              })}
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
              Account
            </label>
            <SelectDropdown
              ariaLabel="Filter by account"
              value={accountFilter}
              onChange={setAccountFilter}
              searchable
              searchPlaceholder="Search accounts or cards…"
              groups={buildAccountSelectGroups({
                accounts,
                creditCards,
                includeSharedGrouping: false,
                emptyOptionLabel: 'All Accounts',
                emptyOptionValue: 'all',
              })}
            />
          </div>

          {togetherSpace && (
            <div>
              <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
                Workspace Scope
              </label>
              <SelectDropdown
                ariaLabel="Filter by workspace scope"
                value={scopeFilter}
                onChange={(val) => setScopeFilter(val as ScopeFilter)}
                options={[
                  {value: 'all', label: 'Combined'},
                  {value: 'mine', label: 'Mine'},
                  {value: 'together', label: togetherSpace.name},
                ]}
              />
            </div>
          )}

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
        </div>
      </SheetModal>

      <TransactionModal
        open={txModalOpen}
        editing={editingTx}
        defaultMonthKey={monthKey}
        onFilterByMerchant={(merchantName) => {
          setSearchField('merchant');
          setSearchQuery(merchantName);
          setDateRangeMode('all');
          setSelectedDate(null);
          setMobileSearchOpen(true);
        }}
        onClose={() => {
          setTxModalOpen(false);
          setEditingTx(null);
        }}
      />
    </div>
  );
};

