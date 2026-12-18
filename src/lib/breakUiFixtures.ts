import {
  getCurrentMonthKey,
  getTodayISO,
  shiftMonthKey,
} from './format';
import {
  buildHistoricalSnapshots,
  resolveSeedTransactionDate,
  SAMPLE_ACCOUNTS,
  SAMPLE_CATEGORIES,
  SAMPLE_CATEGORY_GROUPS,
  SAMPLE_CREDIT_CARDS,
  SAMPLE_FOREX,
  SAMPLE_GOALS,
  SAMPLE_HOLDINGS,
  SAMPLE_INSURANCE,
  SAMPLE_LOANS,
  SAMPLE_POCKETS,
  SAMPLE_RECURRING,
  SAMPLE_TRANSACTIONS,
} from './seedData';
import type {AppUser} from './supabase';
import type {
  Account,
  BudgetCategory,
  CategoryGroup,
  CreditCard,
  CurrencyCode,
  ForexPosition,
  Goal,
  Holding,
  InsurancePolicy,
  Loan,
  NetWorthSnapshot,
  Pocket,
  Receivable,
  RecurringItem,
  SavingsTarget,
  TogetherSpace,
  TrackModuleKey,
  Transaction,
  UserProfile,
} from '../types/finance';

export type BreakUiMode = 'demo' | 'worst' | 'empty' | 'one' | 'huge';

export interface BreakUiSpaceMember {
  uid: string;
  name: string;
  role: 'owner' | 'member';
  isMe: boolean;
}

export interface BreakUiFixture {
  user: AppUser;
  profile: UserProfile;
  accounts: Account[];
  personalAccounts: Account[];
  sharedAccounts: Account[];
  pockets: Pocket[];
  categoryGroups: CategoryGroup[];
  categories: BudgetCategory[];
  transactions: Transaction[];
  personalTransactions: Transaction[];
  sharedTransactions: Transaction[];
  recurringItems: RecurringItem[];
  personalRecurringItems: RecurringItem[];
  sharedRecurringItems: RecurringItem[];
  goals: Goal[];
  personalGoals: Goal[];
  sharedGoals: Goal[];
  holdings: Holding[];
  snapshots: NetWorthSnapshot[];
  savingsTargets: SavingsTarget[];
  creditCards: CreditCard[];
  loans: Loan[];
  receivables?: Receivable[];
  insurancePolicies: InsurancePolicy[];
  forexPositions: ForexPosition[];
  spaces: TogetherSpace[];
  activeSpaceId: string;
  togetherSpace: TogetherSpace | null;
  spaceMembers: BreakUiSpaceMember[];
  partnerName: string | null;
  currency: CurrencyCode;
  enabledModules: TrackModuleKey[];
  activeModules: TrackModuleKey[];
}

const VALID_MODES = new Set<BreakUiMode>(['demo', 'worst', 'empty', 'one', 'huge']);

export function readBreakUiModeFromUrl(): BreakUiMode | null {
  if (typeof window === 'undefined') return null;
  const raw = new URLSearchParams(window.location.search).get('data');
  if (raw && VALID_MODES.has(raw as BreakUiMode)) {
    return raw as BreakUiMode;
  }
  return null;
}

export function writeBreakUiModeToUrl(mode: BreakUiMode | null): void {
  if (typeof window === 'undefined') return;
  const url = new URL(window.location.href);
  if (mode) {
    url.searchParams.set('data', mode);
  } else {
    url.searchParams.delete('data');
  }
  window.history.replaceState({}, '', url.pathname + url.search + url.hash);
}

export function readPublicDemoFromUrl(): boolean {
  if (typeof window === 'undefined') return false;
  return new URLSearchParams(window.location.search).get('preview') === 'demo';
}

export function writePublicDemoToUrl(enabled: boolean, options?: {openSignIn?: boolean}): void {
  if (typeof window === 'undefined') return;
  const url = new URL(window.location.href);
  if (enabled) {
    url.searchParams.set('preview', 'demo');
    url.searchParams.delete('view');
  } else {
    url.searchParams.delete('preview');
    if (options?.openSignIn) {
      url.searchParams.set('view', 'signin');
    }
  }
  window.history.replaceState({}, '', url.pathname + url.search + url.hash);
}

function isoWithDayOffset(dayOffset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + dayOffset);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function isoInMonth(monthKey: string, day: number): string {
  const safeDay = String(Math.max(1, Math.min(28, day))).padStart(2, '0');
  return `${monthKey}-${safeDay}`;
}

function buildDemoFixture(): BreakUiFixture {
  const uid = 'demo_alex';
  const partnerUid = 'demo_sam';
  const spaceId = 'space_demo_household';
  const curMonth = getCurrentMonthKey();

  const user: AppUser = {
    uid,
    email: 'alex.santos@example.com',
    displayName: 'Alex Santos',
    photoURL: null,
  };

  const profile: UserProfile = {
    uid,
    displayName: 'Alex Santos',
    nameConfirmed: true,
    currency: 'PHP',
    theme: 'light',
    onboardingComplete: true,
    defaultSavingsTargetMode: 'percent',
    defaultSavingsTargetValue: 25,
    privacyMode: false,
    enabledModules: ['investments', 'credit_cards', 'loans', 'insurance'],
    paydaySchedule: {preset: '15_30'},
    showSafeToSpend: true,
    accentColor: '#D6D6FF',
    routines: [
      {
        id: 'rtn_demo_commute',
        name: 'Workday Commute',
        icon: 'bus',
        color: 'indigo',
        legs: [
          {
            id: 'leg_commute_1',
            label: 'MRT-3 Beep tap',
            amount: 28,
            categoryId: 'cat_transport',
            accountId: 'acc_beep',
            tags: ['commute'],
          },
          {
            id: 'leg_commute_2',
            label: 'Angkas ride',
            amount: 117,
            categoryId: 'cat_transport',
            accountId: 'acc_gcash',
            tags: ['commute'],
          },
        ],
      },
      {
        id: 'rtn_demo_coffee',
        name: 'Morning Coffee',
        icon: 'coffee',
        color: 'amber',
        legs: [
          {
            id: 'leg_coffee_1',
            label: 'Pickup Coffee',
            amount: 165,
            categoryId: 'cat_coffee',
            accountId: 'acc_gotyme',
            tags: ['coffee'],
          },
        ],
      },
    ],
    togetherSpaceId: spaceId,
    joinedSpaceIds: [spaceId],
    activeSpaceId: spaceId,
  };

  const space: TogetherSpace = {
    id: spaceId,
    name: 'Household & Travel',
    createdBy: uid,
    memberIds: [uid, partnerUid],
    memberNames: {
      [uid]: 'Alex Santos',
      [partnerUid]: 'Sam Reyes',
    },
    memberRoles: {
      [uid]: 'owner',
      [partnerUid]: 'member',
    },
    primaryCurrency: 'PHP',
    inviteCode: 'DEMO42',
    status: 'active',
  };

  const personalAccounts: Account[] = SAMPLE_ACCOUNTS.map((a) => ({
    ...a,
    ownerId: uid,
    ownerName: 'Alex Santos',
    scope: 'mine',
  }));

  const sharedAccounts: Account[] = [
    {
      id: 'acc_shared_house',
      ownerId: partnerUid,
      ownerName: 'Sam Reyes',
      name: 'Shared BPI Bills',
      preset: 'bpi',
      accountType: 'bank',
      currency: 'PHP',
      balance: 28400,
      institution: 'BPI',
      color: 'indigo',
      note: 'Monthly shared utilities',
      scope: 'together',
      spaceId,
      memberIds: [uid, partnerUid],
    },
  ];

  const pockets: Pocket[] = SAMPLE_POCKETS.map((p) => ({...p, ownerId: uid}));
  const categoryGroups: CategoryGroup[] = SAMPLE_CATEGORY_GROUPS.map((g) => ({
    ...g,
    ownerId: uid,
  }));
  const categories: BudgetCategory[] = SAMPLE_CATEGORIES.map((c) => ({...c, ownerId: uid}));

  const todayISO = getTodayISO();
  const now = new Date();
  const nowMins = now.getHours() * 60 + now.getMinutes();
  const formatHHMM = (mins: number) => {
    const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.floor(mins)));
    return `${String(Math.floor(clamped / 60)).padStart(2, '0')}:${String(clamped % 60).padStart(2, '0')}`;
  };
  const firstTodayTime =
    nowMins >= 12 * 60 + 40
      ? '09:18'
      : nowMins >= 120
        ? formatHHMM(nowMins - 90)
        : formatHHMM(Math.max(0, nowMins - 15));
  const secondTodayTime =
    nowMins >= 12 * 60 + 40
      ? '12:35'
      : nowMins >= 120
        ? formatHHMM(nowMins - 30)
        : formatHHMM(Math.max(1, nowMins - 5));
  const seedCreatedEarlierIso = new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString();
  const seedCreatedOlderIso = new Date(Date.now() - 6 * 60 * 60 * 1000).toISOString();
  const todayDemoTransactions: Transaction[] = [
    {
      id: 'tx_demo_today_coffee',
      ownerId: uid,
      type: 'expense',
      amount: 245,
      cashback: 4.9,
      cashbackAccountId: 'acc_gotyme',
      cashbackAccountName: 'GoTyme Bank',
      categoryId: 'cat_coffee',
      categoryName: 'Coffee & Snacks',
      merchant: 'Pickup Coffee',
      note: 'Iced spanish latte via QR Ph (2% rebate)',
      date: todayISO,
      time: firstTodayTime,
      monthKey: curMonth,
      accountId: 'acc_gotyme',
      accountName: 'GoTyme Bank',
      currency: 'PHP',
      tags: ['coffee'],
      loggedByName: 'Alex Santos',
      scope: 'mine',
      createdAt: seedCreatedOlderIso,
    },
    {
      id: 'tx_demo_today_lunch',
      ownerId: uid,
      type: 'expense',
      amount: 485,
      cashback: 14.55,
      cashbackAccountId: 'acc_gcash',
      cashbackAccountName: 'GCash',
      categoryId: 'cat_groceries',
      categoryName: 'Food & Groceries',
      merchant: 'GrabFood',
      note: 'Lunch bowl + delivery',
      date: todayISO,
      time: secondTodayTime,
      monthKey: curMonth,
      accountId: 'acc_gcash',
      accountName: 'GCash',
      currency: 'PHP',
      tags: ['lunch'],
      loggedByName: 'Alex Santos',
      scope: 'mine',
      createdAt: seedCreatedEarlierIso,
    },
    {
      id: 'tx_demo_prev_coffee',
      ownerId: uid,
      type: 'expense',
      amount: 215,
      cashback: 4.3,
      cashbackAccountId: 'acc_gotyme',
      cashbackAccountName: 'GoTyme Bank',
      categoryId: 'cat_coffee',
      categoryName: 'Coffee & Snacks',
      merchant: 'Pickup Coffee',
      note: 'Morning brew before standup',
      date: isoWithDayOffset(-2),
      time: '08:50',
      monthKey: isoWithDayOffset(-2).slice(0, 7),
      accountId: 'acc_gotyme',
      accountName: 'GoTyme Bank',
      currency: 'PHP',
      tags: ['coffee'],
      loggedByName: 'Alex Santos',
      scope: 'mine',
    },
  ];

  const personalTransactions: Transaction[] = [
    ...todayDemoTransactions,
    ...SAMPLE_TRANSACTIONS.map((tx, idx) => {
      const date = resolveSeedTransactionDate(tx.dayOffset, todayISO);
      return {
        id: tx.id,
        ownerId: uid,
        type: tx.type,
        amount: tx.amount,
        ...(idx === 1 && tx.type === 'expense'
          ? {
              cashback: 28,
              cashbackAccountId: tx.accountId,
              cashbackAccountName: tx.accountName,
            }
          : {}),
        categoryId: tx.categoryId,
        categoryName: tx.categoryName,
        merchant: tx.merchant,
        note: tx.note,
        date,
        time: idx % 2 === 0 ? '14:15' : '18:40',
        monthKey: date.slice(0, 7),
        accountId: tx.accountId,
        accountName: tx.accountName,
        toAccountId: tx.toAccountId,
        toAccountName: tx.toAccountName,
        toAmount: tx.toAmount,
        toCurrency: tx.toCurrency,
        currency: tx.currency,
        tags: tx.tags,
        loggedByName: 'Alex Santos',
        scope: 'mine' as const,
      };
    }),
  ];

  const sharedTxDate = isoWithDayOffset(-1);
  const sharedTransactions: Transaction[] = [
    {
      id: 'tx_shared_groceries',
      ownerId: partnerUid,
      type: 'expense',
      amount: 3420,
      categoryId: 'cat_groceries',
      categoryName: 'Food & Groceries',
      merchant: 'S&R Membership Shopping',
      note: 'Shared household pantry',
      date: sharedTxDate,
      time: '17:20',
      monthKey: sharedTxDate.slice(0, 7),
      accountId: 'acc_shared_house',
      accountName: 'Shared BPI Bills',
      currency: 'PHP',
      tags: ['household'],
      loggedByName: 'Sam Reyes',
      scope: 'together',
      spaceId,
      memberIds: [uid, partnerUid],
    },
  ];

  const transactions = [...personalTransactions, ...sharedTransactions].sort((a, b) => {
    const d = b.date.localeCompare(a.date);
    if (d !== 0) return d;
    return (b.time || '').localeCompare(a.time || '');
  });

  const recurringItems: RecurringItem[] = SAMPLE_RECURRING.map((r, idx) => ({
    id: r.id,
    ownerId: uid,
    title: r.title,
    type: r.type,
    amount: r.amount,
    currency: r.currency,
    cadence: r.cadence,
    nextDueDate: isoWithDayOffset(idx === 0 ? 1 : idx + 2),
    categoryId: r.categoryId,
    categoryName: r.categoryName,
    accountId: r.accountId,
    accountName: r.accountName,
    status: 'active',
    note: r.note,
    loggedByName: 'Alex Santos',
    scope: 'mine',
  }));

  const goals: Goal[] = SAMPLE_GOALS.map((g) => ({
    id: g.id,
    ownerId: uid,
    name: g.name,
    targetAmount: g.targetAmount,
    currentAmount: g.currentAmount,
    currency: g.currency,
    targetDate: isoInMonth(shiftMonthKey(curMonth, g.monthsAhead), 15),
    linkedAccountId: g.linkedAccountId,
    status: g.status,
    color: g.color,
    icon: g.icon,
    note: g.note,
    ownerName: 'Alex Santos',
    scope: 'mine',
  }));

  const holdings: Holding[] = SAMPLE_HOLDINGS.map((h) => ({...h, ownerId: uid}));
  const snapshots: NetWorthSnapshot[] = buildHistoricalSnapshots().map((s, idx) => ({
    ...s,
    id: `snap_${idx}`,
    ownerId: uid,
  }));

  const creditCards: CreditCard[] = SAMPLE_CREDIT_CARDS.map((c) => ({...c, ownerId: uid}));
  const loans: Loan[] = SAMPLE_LOANS.map((l) => ({...l, ownerId: uid}));
  const insurancePolicies: InsurancePolicy[] = SAMPLE_INSURANCE.map((p) => ({
    ...p,
    ownerId: uid,
  }));
  const forexPositions: ForexPosition[] = SAMPLE_FOREX.map((f) => ({...f, ownerId: uid}));

  return {
    user,
    profile,
    accounts: [...personalAccounts, ...sharedAccounts],
    personalAccounts,
    sharedAccounts,
    pockets,
    categoryGroups,
    categories,
    transactions,
    personalTransactions,
    sharedTransactions,
    recurringItems,
    personalRecurringItems: recurringItems,
    sharedRecurringItems: [],
    goals,
    personalGoals: goals,
    sharedGoals: [],
    holdings,
    snapshots,
    savingsTargets: [],
    creditCards,
    loans,
    receivables: [
      {
        id: 'demo_rec_1',
        ownerId: uid,
        personName: 'Marco',
        description: 'BGC Dinner Split',
        amount: 1250,
        currency: 'PHP',
        date: getTodayISO(),
        status: 'open',
        note: 'Covered his share on GoTyme',
      },
      {
        id: 'demo_rec_2',
        ownerId: uid,
        personName: 'Jules',
        description: 'Airport Grab Share',
        amount: 420,
        currency: 'PHP',
        date: getTodayISO(),
        status: 'open',
        note: 'GCash transfer pending',
      },
    ],
    insurancePolicies,
    forexPositions,
    spaces: [space],
    activeSpaceId: spaceId,
    togetherSpace: space,
    spaceMembers: [
      {uid, name: 'Alex Santos', role: 'owner', isMe: true},
      {uid: partnerUid, name: 'Sam Reyes', role: 'member', isMe: false},
    ],
    partnerName: 'Sam Reyes',
    currency: 'PHP',
    enabledModules: profile.enabledModules ?? [],
    activeModules: ['investments', 'credit_cards', 'loans', 'insurance'],
  };
}

function buildWorstFixture(): BreakUiFixture {
  const uid = 'worst_aleksandra';
  const curMonth = getCurrentMonthKey();
  const prev1 = shiftMonthKey(curMonth, -1);
  const prev2 = shiftMonthKey(curMonth, -2);
  const prev3 = shiftMonthKey(curMonth, -3);
  const prev4 = shiftMonthKey(curMonth, -4);
  const prev5 = shiftMonthKey(curMonth, -5);

  const memberSeeds: {uid: string; name: string; role: 'owner' | 'member'}[] = [
    {uid, name: 'Aleksandra Wiśniewska-Kowalczyk', role: 'owner'},
    {uid: 'm_fox', name: '🦊 Fox', role: 'member'},
    {uid: 'm_priya', name: '👩🏽‍💻 Priya', role: 'member'},
    {uid: 'm_chris', name: 'Christopher Alexander Montgomery III', role: 'member'},
    {uid: 'm_han', name: 'Đặng Thị Ngọc Hân', role: 'member'},
    {uid: 'm_wang', name: '王秀英', role: 'member'},
    {uid: 'm_nour', name: 'نور الهدى عبد الرحمن', role: 'member'},
    {uid: 'm_j', name: 'J', role: 'member'},
    {uid: 'm_sam', name: '  Sam   Lee ', role: 'member'},
    {uid: 'm_dana', name: 'dana', role: 'member'},
  ];

  const spaceId1 = 'space_worst_1';
  const spaceId2 = 'space_worst_2';
  const memberIds = memberSeeds.map((m) => m.uid);
  const memberNames = Object.fromEntries(memberSeeds.map((m) => [m.uid, m.name]));
  const memberRoles = Object.fromEntries(memberSeeds.map((m) => [m.uid, m.role]));

  const spaces: TogetherSpace[] = [
    {
      id: spaceId1,
      name: 'Northwind-Holdings Family & Household Shared Expense Ledger',
      createdBy: uid,
      memberIds,
      memberNames,
      memberRoles,
      primaryCurrency: 'PHP',
      inviteCode: 'WRST99',
      status: 'active',
    },
    {
      id: spaceId2,
      name: 'Benachrichtigungseinstellungen Ops',
      createdBy: 'm_chris',
      memberIds: [uid, 'm_chris'],
      memberNames: {
        [uid]: 'Aleksandra Wiśniewska-Kowalczyk',
        m_chris: 'Christopher Alexander Montgomery III',
      },
      memberRoles: {[uid]: 'member', m_chris: 'owner'},
      primaryCurrency: 'PHP',
      inviteCode: 'WRST02',
      status: 'active',
    },
  ];

  const user: AppUser = {
    uid,
    email: 'bartholomew.fitzgerald@northwind-industries-holdings.example.com',
    displayName: 'Aleksandra Wiśniewska-Kowalczyk',
    photoURL: null,
  };

  const profile: UserProfile = {
    uid,
    displayName: 'Aleksandra Wiśniewska-Kowalczyk',
    nameConfirmed: true,
    currency: 'PHP',
    theme: 'light',
    onboardingComplete: true,
    defaultSavingsTargetMode: 'percent',
    defaultSavingsTargetValue: 20,
    privacyMode: false,
    showSafeToSpend: true,
    paydaySchedule: {preset: '15_30'},
    monthlyNetIncome: 12345678.9,
    workHoursPerMonth: 160,
    showHoursOfWork: true,
    enabledModules: ['investments', 'credit_cards', 'loans', 'insurance'],
    routines: [
      {
        id: 'w_rtn_1',
        name: 'Northwind Executive Cross-Town Client Commute & Toll Bundle',
        icon: 'bus',
        color: 'indigo',
        legs: [
          {
            id: 'w_leg_1',
            label: 'Skyway Stage 3 & NAIAX Priority RFID Reload',
            amount: 128450.75,
            categoryId: 'w_cat_trans',
            accountId: 'w_acc_long',
            tags: ['commute', 'benachrichtigungseinstellungen'],
          },
          {
            id: 'w_leg_2',
            label: 'bartholomew.fitzgerald@northwind-industries-holdings.example.com',
            amount: 9850,
            categoryId: 'w_cat_de',
            accountId: 'w_acc_german',
            tags: ['ops'],
          },
          {
            id: 'w_leg_3',
            label: 'Đặng Thị Ngọc Hân Specialty Banh Mi & Coffee',
            amount: 0.1 + 0.2,
            categoryId: 'w_cat_coffee',
            accountId: 'w_acc_x',
            tags: [],
          },
        ],
      },
      {
        id: 'w_rtn_2',
        name: 'Benachrichtigungseinstellungen',
        icon: 'coffee',
        color: 'amber',
        legs: [
          {
            id: 'w_leg_4',
            label: '<script>alert(1)</script> Espresso',
            amount: 12345678.9,
            categoryId: 'w_cat_xss',
            accountId: 'w_acc_long',
            tags: ['coffee'],
          },
        ],
      },
      {
        id: 'w_rtn_3',
        name: 'R',
        icon: 'zap',
        color: 'teal',
        legs: [
          {
            id: 'w_leg_5',
            label: 'J',
            amount: 1,
            categoryId: 'w_cat_a',
            accountId: 'w_acc_x',
            tags: [],
          },
        ],
      },
    ],
    togetherSpaceId: spaceId1,
    joinedSpaceIds: [spaceId1, spaceId2],
    activeSpaceId: spaceId1,
  };

  const personalAccounts: Account[] = [
    {
      id: 'w_acc_long',
      ownerId: uid,
      name: 'Bank of the Philippine Islands — Priority Wealth Multi-Currency Payroll Checking',
      preset: 'bpi',
      accountType: 'bank',
      currency: 'PHP',
      balance: 12345678.9,
      institution: 'Bank of the Philippine Islands — Private Banking Division Metro Manila',
      color: 'teal',
      note: '80-char account name & 8-figure balance',
      scope: 'mine',
    },
    {
      id: 'w_acc_german',
      ownerId: uid,
      name: 'Benachrichtigungseinstellungen',
      preset: 'gotyme',
      accountType: 'bank',
      currency: 'PHP',
      balance: -485250.5,
      institution: 'Northwind-Industries-Holdings-Treasury.example.com',
      color: 'rose',
      note: 'Negative overdrawn account balance',
      scope: 'mine',
    },
    {
      id: 'w_acc_usdt',
      ownerId: uid,
      name: 'Tether Treasury Reserve (Multi-Sig Cold Storage)',
      preset: 'crypto',
      accountType: 'crypto',
      currency: 'USDT',
      balance: 42150.75,
      institution: 'Hardware Vault',
      color: 'indigo',
      note: 'Non-ISO currency code',
      scope: 'mine',
    },
    {
      id: 'w_acc_jpy',
      ownerId: uid,
      name: 'Tokyo Travel & Equity Settlement Reserve',
      preset: 'wise',
      accountType: 'bank',
      currency: 'JPY',
      balance: 98500000,
      institution: 'Wise Europe SA',
      color: 'sky',
      note: 'Zero-decimal large JPY figure',
      scope: 'mine',
    },
    {
      id: 'w_acc_uniondigital',
      ownerId: uid,
      name: 'UnionDigital Bank',
      preset: 'uniondigital',
      accountType: 'bank',
      currency: 'PHP',
      balance: 1295691.29,
      institution: 'UnionDigital Bank Inc.',
      color: 'indigo',
      note: '7-figure PHP balance + long PH digital bank name + pockets stress test',
      scope: 'mine',
    },
    {
      id: 'w_acc_gotyme_main',
      ownerId: uid,
      name: 'GoTyme Bank',
      preset: 'gotyme',
      accountType: 'bank',
      currency: 'PHP',
      balance: 1295691.29,
      institution: 'GoTyme Bank Corporation',
      color: 'teal',
      note: '7-figure PHP balance + Go Save pockets badge test',
      scope: 'mine',
    },
    {
      id: 'w_acc_x',
      ownerId: uid,
      name: 'X',
      preset: 'cash',
      accountType: 'cash',
      currency: 'PHP',
      balance: 0,
      institution: '',
      color: 'slate',
      note: 'Single-char account with 0 balance',
      scope: 'mine',
    },
  ];

  const sharedAccounts: Account[] = [
    {
      id: 'w_acc_shared',
      ownerId: 'm_fox',
      ownerName: '🦊 Fox',
      name: 'bartholomew.fitzgerald@northwind-industries-holdings.example.com',
      preset: 'gcash',
      accountType: 'ewallet',
      currency: 'PHP',
      balance: 1284000,
      institution: 'GCash Enterprise',
      color: 'amber',
      note: 'Unbreakable email as account name',
      scope: 'together',
      spaceId: spaceId1,
      memberIds,
    },
  ];

  const pockets: Pocket[] = [
    {
      id: 'w_pkt_1',
      ownerId: uid,
      accountId: 'w_acc_long',
      name: 'Paramètres de confidentialité et de sécurité — Contingency Sinking Reserve',
      balance: 450000,
      targetAmount: 1000000,
      note: '',
    },
    {
      id: 'w_pkt_2',
      ownerId: uid,
      accountId: 'w_acc_long',
      name: 'BenachrichtigungseinstellungenReserve',
      balance: 1450000,
      targetAmount: 1000000,
      note: 'Over-target 145%',
    },
    {
      id: 'w_pkt_3',
      ownerId: uid,
      accountId: 'w_acc_german',
      name: 'P',
      balance: 0,
      targetAmount: 0,
      note: '',
    },
    {
      id: 'w_pkt_4',
      ownerId: uid,
      accountId: 'w_acc_long',
      name: 'bartholomew.fitzgerald@northwind-industries-holdings.example.com',
      balance: 25000,
      targetAmount: 100000,
      note: 'Unbreakable email pocket name',
    },
    {
      id: 'w_pkt_5',
      ownerId: uid,
      accountId: 'w_acc_uniondigital',
      name: 'Emergency Reserve',
      balance: 250000,
      targetAmount: 500000,
      note: '',
    },
    {
      id: 'w_pkt_6',
      ownerId: uid,
      accountId: 'w_acc_uniondigital',
      name: 'Tax Buffer',
      balance: 120000,
      targetAmount: 200000,
      note: '',
    },
    {
      id: 'w_pkt_7',
      ownerId: uid,
      accountId: 'w_acc_gotyme_main',
      name: 'Japan Autumn Trip',
      balance: 85000,
      targetAmount: 150000,
      note: '',
    },
  ];

  const categoryGroups: CategoryGroup[] = [
    {id: 'w_grp_inc', ownerId: uid, name: 'Income', groupType: 'income', color: 'sage', icon: 'briefcase', sortOrder: 0},
    {id: 'w_grp_exp', ownerId: uid, name: 'Operating & Living Expenses', groupType: 'expense', color: 'indigo', icon: 'layers', sortOrder: 1},
    {id: 'w_grp_long', ownerId: uid, name: 'Paramètres de confidentialité et de sécurité — Shared Ops', groupType: 'expense', color: 'plum', icon: 'sparkles', sortOrder: 2},
    {id: 'w_grp_empty', ownerId: uid, name: 'Empty Future Allocation Group', groupType: 'expense', color: 'slate', icon: 'home', sortOrder: 3},
  ];

  const categories: BudgetCategory[] = [
    {id: 'w_cat_salary', ownerId: uid, name: 'Executive Compensation & Retainers', monthlyLimit: 0, color: 'sage', icon: 'briefcase', groupId: 'w_grp_inc', categoryType: 'income'},
    {id: 'w_cat_fr', ownerId: uid, name: 'Paramètres de confidentialité et de sécurité', monthlyLimit: 250000, color: 'indigo', icon: 'home', groupId: 'w_grp_exp', categoryType: 'expense'},
    {id: 'w_cat_vi', ownerId: uid, name: 'Đặng Thị Ngọc Hân Wellness & Medical Care', monthlyLimit: 80000, color: 'teal', icon: 'heart', groupId: 'w_grp_exp', categoryType: 'expense'},
    {id: 'w_cat_de', ownerId: uid, name: 'Benachrichtigungseinstellungen', monthlyLimit: 45000, color: 'amber', icon: 'zap', groupId: 'w_grp_long', categoryType: 'expense'},
    {id: 'w_cat_xss', ownerId: uid, name: '<script>alert(1)</script> & Misc', monthlyLimit: 25000, color: 'rose', icon: 'sparkles', groupId: 'w_grp_long', categoryType: 'expense'},
    {id: 'w_cat_food', ownerId: uid, name: 'Food, Groceries & Weekly Household Provisioning', monthlyLimit: 60000, color: 'amber', icon: 'utensils', groupId: 'w_grp_exp', categoryType: 'expense'},
    {id: 'w_cat_trans', ownerId: uid, name: 'Transport & Commute', monthlyLimit: 30000, color: 'sky', icon: 'car', groupId: 'w_grp_exp', categoryType: 'expense'},
    {id: 'w_cat_travel', ownerId: uid, name: 'Travel & International Flights', monthlyLimit: 120000, color: 'plum', icon: 'plane', groupId: 'w_grp_exp', categoryType: 'expense'},
    {id: 'w_cat_subs', ownerId: uid, name: 'Subscriptions & Cloud Infrastructure', monthlyLimit: 20000, color: 'slate', icon: 'layers', groupId: 'w_grp_exp', categoryType: 'expense'},
    {id: 'w_cat_gifts', ownerId: uid, name: 'Gifts & Charitable Donations', monthlyLimit: 15000, color: 'rose', icon: 'gift', groupId: 'w_grp_exp', categoryType: 'expense'},
    {id: 'w_cat_coffee', ownerId: uid, name: 'Coffee & Matcha', monthlyLimit: 12000, color: 'amber', icon: 'coffee', groupId: 'w_grp_exp', categoryType: 'expense'},
    {id: 'w_cat_a', ownerId: uid, name: 'A', monthlyLimit: 0, color: 'sage', icon: 'shopping-bag', categoryType: 'expense'},
  ];

  const today = getTodayISO();
  const yesterday = isoWithDayOffset(-1);
  const twoDaysAgo = isoWithDayOffset(-2);
  const threeDaysAgo = isoWithDayOffset(-3);
  const fiveDaysAgo = isoWithDayOffset(-5);
  const futureDate = isoWithDayOffset(3);
  const twelveDaysAgo = isoWithDayOffset(-12);

  const longNote230 =
    'Line one: Quarterly reconciliation invoice including cross-border FX settlement fees, multi-entity tax withholding, and courier dispatch — please verify receipt #9f8e7d6c-5b4a-4c3d-8e2f-1a0b9c8d7e6f before closing month-end.';

  const personalTransactions: Transaction[] = [
    {
      id: 'w_tx_3',
      ownerId: uid,
      type: 'expense',
      amount: 0.1 + 0.2,
      categoryId: 'w_cat_vi',
      categoryName: 'Đặng Thị Ngọc Hân Wellness & Medical Care',
      merchant: 'Đặng Thị Ngọc Hân Specialty Banh Mi & Coffee',
      note: '',
      date: yesterday,
      monthKey: yesterday.slice(0, 7),
      accountId: 'w_acc_long',
      accountName: 'Bank of the Philippine Islands — Priority Wealth Multi-Currency Payroll Checking',
      currency: 'PHP',
      tags: ['coffee'],
      loggedByName: 'Christopher Alexander Montgomery III',
      scope: 'mine',
    },
    {
      id: 'w_tx_4',
      ownerId: uid,
      type: 'expense',
      amount: 1284.75,
      categoryId: 'w_cat_xss',
      categoryName: '<script>alert(1)</script> & Misc',
      merchant: '<script>alert(1)</script> &amp; **bold**',
      note: 'Escaping test: <b>raw html</b> &amp; https://example.com/workspaces/acme/projects/q3-launch/docs/9f8e7d6c5b4a?tab=comments',
      date: twoDaysAgo,
      monthKey: twoDaysAgo.slice(0, 7),
      accountId: 'w_acc_german',
      accountName: 'Benachrichtigungseinstellungen',
      currency: 'PHP',
      tags: ['security-audit'],
      loggedByName: 'نور الهدى عبد الرحمن',
      scope: 'mine',
    },
    {
      id: 'w_tx_5',
      ownerId: uid,
      type: 'income',
      amount: 15850000,
      categoryId: 'w_cat_salary',
      categoryName: 'Executive Compensation & Retainers',
      merchant: 'J',
      note: 'Single-letter merchant + 8-figure income',
      date: threeDaysAgo,
      monthKey: threeDaysAgo.slice(0, 7),
      accountId: 'w_acc_long',
      accountName: 'Bank of the Philippine Islands — Priority Wealth Multi-Currency Payroll Checking',
      currency: 'PHP',
      tags: ['payroll'],
      loggedByName: '王秀英',
      scope: 'mine',
    },
    {
      id: 'w_tx_6',
      ownerId: uid,
      type: 'transfer',
      amount: 1284500,
      categoryId: 'transfer',
      categoryName: 'Transfer',
      merchant: 'FX Rebalance Transfer',
      note: 'Multi-currency transfer JPY to PHP',
      date: fiveDaysAgo,
      monthKey: fiveDaysAgo.slice(0, 7),
      accountId: 'w_acc_jpy',
      accountName: 'Tokyo Travel & Equity Settlement Reserve',
      toAccountId: 'w_acc_long',
      toAccountName: 'Bank of the Philippine Islands — Priority Wealth Multi-Currency Payroll Checking',
      toAmount: 485000,
      toCurrency: 'PHP',
      currency: 'JPY',
      tags: [],
      loggedByName: '  Sam   Lee ',
      scope: 'mine',
    },
    {
      id: 'w_tx_7',
      ownerId: uid,
      type: 'expense',
      amount: 38400,
      categoryId: 'w_cat_travel',
      categoryName: 'Travel & International Flights',
      merchant: 'Future Flight Booking — Narita Express & Shinkansen',
      note: 'Future-dated entry (relative time check)',
      date: futureDate,
      monthKey: futureDate.slice(0, 7),
      accountId: 'w_acc_long',
      accountName: 'Bank of the Philippine Islands — Priority Wealth Multi-Currency Payroll Checking',
      currency: 'PHP',
      tags: ['tokyo-2026'],
      loggedByName: 'dana',
      scope: 'mine',
    },
    {
      id: 'w_tx_8',
      ownerId: uid,
      type: 'expense',
      amount: 64200,
      categoryId: 'w_cat_food',
      categoryName: 'Food, Groceries & Weekly Household Provisioning',
      merchant: 'Landers Superstore & Rustans Marketplace',
      note: '12 days ago check',
      date: twelveDaysAgo,
      monthKey: twelveDaysAgo.slice(0, 7),
      accountId: 'w_acc_long',
      accountName: 'Bank of the Philippine Islands — Priority Wealth Multi-Currency Payroll Checking',
      currency: 'PHP',
      tags: ['groceries'],
      loggedByName: 'Aleksandra Wiśniewska-Kowalczyk',
      scope: 'mine',
    },
    {
      id: 'w_tx_c9',
      ownerId: uid,
      type: 'expense',
      amount: 14500,
      categoryId: 'w_cat_trans',
      categoryName: 'Transport & Commute',
      merchant: 'Skyway RFID & Grab Enterprise',
      note: '',
      date: twelveDaysAgo,
      monthKey: twelveDaysAgo.slice(0, 7),
      accountId: 'w_acc_x',
      accountName: 'X',
      currency: 'PHP',
      tags: ['commute'],
      loggedByName: 'J',
      scope: 'mine',
    },
    {
      id: 'w_tx_c10',
      ownerId: uid,
      type: 'expense',
      amount: 18900,
      categoryId: 'w_cat_subs',
      categoryName: 'Subscriptions & Cloud Infrastructure',
      merchant: 'Cloudflare Workers & AWS Billing',
      note: '',
      date: twelveDaysAgo,
      monthKey: twelveDaysAgo.slice(0, 7),
      accountId: 'w_acc_usdt',
      accountName: 'Tether Treasury Reserve (Multi-Sig Cold Storage)',
      currency: 'USD',
      tags: ['infra'],
      loggedByName: 'Aleksandra Wiśniewska-Kowalczyk',
      scope: 'mine',
    },
    {
      id: 'w_tx_c11',
      ownerId: uid,
      type: 'expense',
      amount: 9200,
      categoryId: 'w_cat_gifts',
      categoryName: 'Gifts & Charitable Donations',
      merchant: 'Ayala Museum Patronage & Flowers',
      note: '',
      date: fiveDaysAgo,
      monthKey: fiveDaysAgo.slice(0, 7),
      accountId: 'w_acc_long',
      accountName: 'Bank of the Philippine Islands — Priority Wealth Multi-Currency Payroll Checking',
      currency: 'PHP',
      tags: [],
      loggedByName: 'Đặng Thị Ngọc Hân',
      scope: 'mine',
    },
    {
      id: 'w_tx_c12',
      ownerId: uid,
      type: 'expense',
      amount: 4650,
      categoryId: 'w_cat_coffee',
      categoryName: 'Coffee & Matcha',
      merchant: 'Single Origin Rockwell',
      note: '',
      date: threeDaysAgo,
      monthKey: threeDaysAgo.slice(0, 7),
      accountId: 'w_acc_long',
      accountName: 'Bank of the Philippine Islands — Priority Wealth Multi-Currency Payroll Checking',
      currency: 'PHP',
      tags: [],
      loggedByName: 'Aleksandra Wiśniewska-Kowalczyk',
      scope: 'mine',
    },
    {
      id: 'w_tx_c13',
      ownerId: uid,
      type: 'expense',
      amount: 1950,
      categoryId: 'w_cat_a',
      categoryName: 'A',
      merchant: 'Corner Store',
      note: '',
      date: twoDaysAgo,
      monthKey: twoDaysAgo.slice(0, 7),
      accountId: 'w_acc_x',
      accountName: 'X',
      currency: 'PHP',
      tags: [],
      loggedByName: 'J',
      scope: 'mine',
    },
    // Historical months (mix of surplus, moderate 12% amber, and deficit crimson month)
    {
      id: 'w_tx_m1_inc',
      ownerId: uid,
      type: 'income',
      amount: 240000,
      categoryId: 'w_cat_salary',
      categoryName: 'Executive Compensation & Retainers',
      merchant: 'Monthly Consulting Retainer',
      note: '',
      date: isoInMonth(prev1, 15),
      monthKey: prev1,
      accountId: 'w_acc_long',
      accountName: 'Bank of the Philippine Islands — Priority Wealth Multi-Currency Payroll Checking',
      currency: 'PHP',
      tags: ['payroll'],
      loggedByName: 'Aleksandra Wiśniewska-Kowalczyk',
      scope: 'mine',
    },
    {
      id: 'w_tx_m1_exp',
      ownerId: uid,
      type: 'expense',
      amount: 295000,
      categoryId: 'w_cat_fr',
      categoryName: 'Paramètres de confidentialité et de sécurité',
      merchant: 'Deficit Month Equipment Overhaul',
      note: 'Triggers negative Net Cash Flow and negative Savings Rate bar',
      date: isoInMonth(prev1, 20),
      monthKey: prev1,
      accountId: 'w_acc_long',
      accountName: 'Bank of the Philippine Islands — Priority Wealth Multi-Currency Payroll Checking',
      currency: 'PHP',
      tags: ['equipment'],
      loggedByName: 'Aleksandra Wiśniewska-Kowalczyk',
      scope: 'mine',
    },
    {
      id: 'w_tx_m2_inc',
      ownerId: uid,
      type: 'income',
      amount: 310000,
      categoryId: 'w_cat_salary',
      categoryName: 'Executive Compensation & Retainers',
      merchant: 'Monthly Retainer',
      note: '',
      date: isoInMonth(prev2, 15),
      monthKey: prev2,
      accountId: 'w_acc_long',
      accountName: 'Bank of the Philippine Islands — Priority Wealth Multi-Currency Payroll Checking',
      currency: 'PHP',
      tags: ['payroll'],
      loggedByName: 'Aleksandra Wiśniewska-Kowalczyk',
      scope: 'mine',
    },
    {
      id: 'w_tx_m2_exp',
      ownerId: uid,
      type: 'expense',
      amount: 272800,
      categoryId: 'w_cat_de',
      categoryName: 'Benachrichtigungseinstellungen',
      merchant: 'Mid-Tier Amber Savings Month Expense',
      note: '12% savings rate -> amber bar',
      date: isoInMonth(prev2, 22),
      monthKey: prev2,
      accountId: 'w_acc_german',
      accountName: 'Benachrichtigungseinstellungen',
      currency: 'PHP',
      tags: ['ops'],
      loggedByName: 'Aleksandra Wiśniewska-Kowalczyk',
      scope: 'mine',
    },
    {
      id: 'w_tx_m3_inc',
      ownerId: uid,
      type: 'income',
      amount: 420000,
      categoryId: 'w_cat_salary',
      categoryName: 'Executive Compensation & Retainers',
      merchant: 'Q3 Advisory Payout',
      note: '',
      date: isoInMonth(prev3, 15),
      monthKey: prev3,
      accountId: 'w_acc_long',
      accountName: 'Bank of the Philippine Islands — Priority Wealth Multi-Currency Payroll Checking',
      currency: 'PHP',
      tags: ['payroll'],
      loggedByName: 'Aleksandra Wiśniewska-Kowalczyk',
      scope: 'mine',
    },
    {
      id: 'w_tx_m3_exp',
      ownerId: uid,
      type: 'expense',
      amount: 245000,
      categoryId: 'w_cat_travel',
      categoryName: 'Travel & International Flights',
      merchant: 'Zurich & Tokyo Summit',
      note: '',
      date: isoInMonth(prev3, 18),
      monthKey: prev3,
      accountId: 'w_acc_long',
      accountName: 'Bank of the Philippine Islands — Priority Wealth Multi-Currency Payroll Checking',
      currency: 'PHP',
      tags: ['travel'],
      loggedByName: 'Aleksandra Wiśniewska-Kowalczyk',
      scope: 'mine',
    },
    {
      id: 'w_tx_m4_inc',
      ownerId: uid,
      type: 'income',
      amount: 260000,
      categoryId: 'w_cat_salary',
      categoryName: 'Executive Compensation & Retainers',
      merchant: 'Retainer',
      note: '',
      date: isoInMonth(prev4, 15),
      monthKey: prev4,
      accountId: 'w_acc_long',
      accountName: 'Bank of the Philippine Islands — Priority Wealth Multi-Currency Payroll Checking',
      currency: 'PHP',
      tags: [],
      loggedByName: 'Aleksandra Wiśniewska-Kowalczyk',
      scope: 'mine',
    },
    {
      id: 'w_tx_m4_exp',
      ownerId: uid,
      type: 'expense',
      amount: 195000,
      categoryId: 'w_cat_food',
      categoryName: 'Food, Groceries & Weekly Household Provisioning',
      merchant: 'Household Quarterly Provisioning',
      note: '',
      date: isoInMonth(prev4, 19),
      monthKey: prev4,
      accountId: 'w_acc_long',
      accountName: 'Bank of the Philippine Islands — Priority Wealth Multi-Currency Payroll Checking',
      currency: 'PHP',
      tags: [],
      loggedByName: 'Aleksandra Wiśniewska-Kowalczyk',
      scope: 'mine',
    },
    {
      id: 'w_tx_m5_inc',
      ownerId: uid,
      type: 'income',
      amount: 280000,
      categoryId: 'w_cat_salary',
      categoryName: 'Executive Compensation & Retainers',
      merchant: 'Retainer',
      note: '',
      date: isoInMonth(prev5, 15),
      monthKey: prev5,
      accountId: 'w_acc_long',
      accountName: 'Bank of the Philippine Islands — Priority Wealth Multi-Currency Payroll Checking',
      currency: 'PHP',
      tags: [],
      loggedByName: 'Aleksandra Wiśniewska-Kowalczyk',
      scope: 'mine',
    },
    {
      id: 'w_tx_m5_exp',
      ownerId: uid,
      type: 'expense',
      amount: 210000,
      categoryId: 'w_cat_de',
      categoryName: 'Benachrichtigungseinstellungen',
      merchant: 'Annual Insurance & Tax Reserve',
      note: '',
      date: isoInMonth(prev5, 21),
      monthKey: prev5,
      accountId: 'w_acc_long',
      accountName: 'Bank of the Philippine Islands — Priority Wealth Multi-Currency Payroll Checking',
      currency: 'PHP',
      tags: [],
      loggedByName: 'Aleksandra Wiśniewska-Kowalczyk',
      scope: 'mine',
    },
  ];

  const sharedTransactions: Transaction[] = [
    {
      id: 'w_tx_1',
      ownerId: 'm_fox',
      type: 'expense',
      amount: 12345678.9,
      categoryId: 'w_cat_fr',
      categoryName: 'Paramètres de confidentialité et de sécurité',
      merchant:
        'Metropolitan Manila Inter-Island Logistics & Enterprise Fulfillment Corporation — Makati Branch 04',
      note: longNote230,
      date: today,
      monthKey: today.slice(0, 7),
      accountId: 'w_acc_shared',
      accountName: 'bartholomew.fitzgerald@northwind-industries-holdings.example.com',
      currency: 'PHP',
      tags: [
        'customer-feedback-from-enterpri',
        'q4-quarterly-reconciliation-log',
        'benachrichtigungseinstellungen',
        'shared-household-ops-budget',
        'urgent-review',
      ],
      loggedByName: '🦊 Fox',
      scope: 'together',
      spaceId: spaceId1,
      memberIds,
    },
    {
      id: 'w_tx_2',
      ownerId: 'm_priya',
      type: 'expense',
      amount: 48920.5,
      categoryId: 'w_cat_de',
      categoryName: 'Benachrichtigungseinstellungen',
      merchant: 'bartholomew.fitzgerald@northwind-industries-holdings.example.com',
      note: 'Unbreakable email merchant + single-entry tag',
      date: today,
      monthKey: today.slice(0, 7),
      accountId: 'w_acc_shared',
      accountName: 'bartholomew.fitzgerald@northwind-industries-holdings.example.com',
      currency: 'PHP',
      tags: ['solo-tag'],
      loggedByName: '👩🏽‍💻 Priya',
      scope: 'together',
      spaceId: spaceId1,
      memberIds,
    },
  ];

  const transactions = [...personalTransactions, ...sharedTransactions].sort((a, b) =>
    b.date.localeCompare(a.date)
  );

  const personalRecurringItems: RecurringItem[] = [
    {
      id: 'w_rec_1',
      ownerId: uid,
      title:
        'Annual Condominium Association Dues & Building Reserve Assessment — Bonifacio Global City Tower 2',
      type: 'expense',
      amount: 12345678.9,
      currency: 'PHP',
      cadence: 'monthly',
      nextDueDate: twoDaysAgo,
      categoryId: 'w_cat_fr',
      categoryName: 'Paramètres de confidentialité et de sécurité',
      accountId: 'w_acc_long',
      accountName: 'Bank of the Philippine Islands — Priority Wealth Multi-Currency Payroll Checking',
      status: 'active',
      note: 'Overdue mega-title bill',
      loggedByName: 'Aleksandra Wiśniewska-Kowalczyk',
      scope: 'mine',
    },
    {
      id: 'w_rec_daily',
      ownerId: uid,
      title: 'Daily Espresso & Commute Top-Up',
      type: 'expense',
      amount: 350,
      currency: 'PHP',
      cadence: 'daily',
      nextDueDate: today,
      categoryId: 'w_cat_coffee',
      categoryName: 'Coffee & Matcha',
      accountId: 'w_acc_long',
      accountName: 'Bank of the Philippine Islands — Priority Wealth Multi-Currency Payroll Checking',
      status: 'active',
      note: 'Tests daily recurrence in Calendar View',
      loggedByName: 'Aleksandra Wiśniewska-Kowalczyk',
      scope: 'mine',
    },
    {
      id: 'w_rec_weekly',
      ownerId: uid,
      title: 'Weekly Market & Pantry Courier',
      type: 'expense',
      amount: 4200,
      currency: 'PHP',
      cadence: 'weekly',
      nextDueDate: today,
      categoryId: 'w_cat_food',
      categoryName: 'Food, Groceries & Weekly Household Provisioning',
      accountId: 'w_acc_long',
      accountName: 'Bank of the Philippine Islands — Priority Wealth Multi-Currency Payroll Checking',
      status: 'active',
      note: 'Tests weekly cadence',
      loggedByName: 'Aleksandra Wiśniewska-Kowalczyk',
      scope: 'mine',
    },
    {
      id: 'w_rec_yearly',
      ownerId: uid,
      title: 'Yearly Domain & Enterprise TLS Renewal',
      type: 'expense',
      amount: 18500,
      currency: 'PHP',
      cadence: 'yearly',
      nextDueDate: futureDate,
      categoryId: 'w_cat_subs',
      categoryName: 'Subscriptions & Cloud Infrastructure',
      accountId: 'w_acc_usdt',
      accountName: 'Tether Treasury Reserve (Multi-Sig Cold Storage)',
      status: 'active',
      note: '',
      loggedByName: 'Aleksandra Wiśniewska-Kowalczyk',
      scope: 'mine',
    },
    {
      id: 'w_rec_paused',
      ownerId: uid,
      title: 'billing@northwind-industries-holdings-settlement.example.com',
      type: 'expense',
      amount: 24990,
      currency: 'PHP',
      cadence: 'monthly',
      nextDueDate: twelveDaysAgo,
      categoryId: 'w_cat_subs',
      categoryName: 'Subscriptions & Cloud Infrastructure',
      accountId: 'w_acc_shared',
      accountName: 'bartholomew.fitzgerald@northwind-industries-holdings.example.com',
      status: 'paused',
      note: 'Paused email-title item',
      loggedByName: 'Aleksandra Wiśniewska-Kowalczyk',
      scope: 'mine',
    },
    ...Array.from({length: 12}, (_, idx) => ({
      id: `w_rec_extra_${idx}`,
      ownerId: uid,
      title: `Recurring Utility & Cloud License #${idx + 2}`,
      type: 'expense' as const,
      amount: 1284 + idx * 350,
      currency: 'PHP' as CurrencyCode,
      cadence: 'monthly' as const,
      nextDueDate: isoWithDayOffset(idx % 3),
      categoryId: 'w_cat_subs',
      categoryName: 'Subscriptions & Cloud Infrastructure',
      accountId: 'w_acc_long',
      accountName: 'Bank of the Philippine Islands — Priority Wealth Multi-Currency Payroll Checking',
      status: 'active' as const,
      note: '',
      loggedByName: 'Aleksandra Wiśniewska-Kowalczyk',
      scope: 'mine' as const,
    })),
  ];

  const sharedRecurringItems: RecurringItem[] = [
    {
      id: 'w_rec_shared_inc',
      ownerId: 'm_fox',
      title: 'Q4 Shared Rental Distribution — Bonifacio Global City Tower 2',
      type: 'income',
      amount: 125000,
      currency: 'PHP',
      cadence: 'monthly',
      nextDueDate: today,
      categoryId: 'w_cat_salary',
      categoryName: 'Executive Compensation & Retainers',
      accountId: 'w_acc_shared',
      accountName: 'bartholomew.fitzgerald@northwind-industries-holdings.example.com',
      status: 'active',
      note: 'Shared recurring inflow',
      loggedByName: '🦊 Fox',
      scope: 'together',
      spaceId: spaceId1,
      memberIds,
    },
  ];

  const personalGoals: Goal[] = [
    {
      id: 'w_goal_1',
      ownerId: uid,
      name: 'Aleksandra & Northwind-Holdings Multi-Year Capital Preservation & Relocation Fund',
      targetAmount: 50000000,
      currentAmount: 12345678.9,
      currency: 'PHP',
      targetDate: isoWithDayOffset(180),
      linkedAccountId: 'w_acc_long',
      status: 'active',
      color: 'indigo',
      icon: 'sparkles',
      note: longNote230,
      ownerName: 'Aleksandra Wiśniewska-Kowalczyk',
      scope: 'mine',
    },
    {
      id: 'w_goal_2',
      ownerId: uid,
      name: 'Benachrichtigungseinstellungen',
      targetAmount: 100000,
      currentAmount: 85000,
      currency: 'PHP',
      targetDate: isoWithDayOffset(-20),
      linkedAccountId: 'w_acc_german',
      status: 'active',
      color: 'rose',
      icon: 'zap',
      note: 'Past-due target date check',
      ownerName: 'Aleksandra Wiśniewska-Kowalczyk',
      scope: 'mine',
    },
    {
      id: 'w_goal_3',
      ownerId: uid,
      name: 'G',
      targetAmount: 500000,
      currentAmount: 550000,
      currency: 'PHP',
      targetDate: '',
      status: 'completed',
      color: 'sage',
      icon: 'briefcase',
      note: 'Completed over-funded goal',
      ownerName: 'Aleksandra Wiśniewska-Kowalczyk',
      scope: 'mine',
    },
    {
      id: 'w_goal_4',
      ownerId: uid,
      name: '<script>alert(1)</script> & Emergency Vault',
      targetAmount: 250000,
      currentAmount: 0,
      currency: 'PHP',
      targetDate: isoWithDayOffset(365),
      status: 'archived',
      color: 'slate',
      icon: 'layers',
      note: '',
      ownerName: 'Aleksandra Wiśniewska-Kowalczyk',
      scope: 'mine',
    },
  ];

  const sharedGoals: Goal[] = [
    {
      id: 'w_goal_shared',
      ownerId: 'm_fox',
      name: 'Shared Tokyo & Kyoto Sabbatical Reserve — Northwind Family',
      targetAmount: 1200000,
      currentAmount: 420000,
      currency: 'PHP',
      targetDate: isoWithDayOffset(240),
      linkedAccountId: 'w_acc_shared',
      status: 'active',
      color: 'teal',
      icon: 'plane',
      note: 'Shared goal item',
      ownerName: '🦊 Fox',
      scope: 'together',
      spaceId: spaceId1,
      memberIds,
    },
  ];

  const goals: Goal[] = [...personalGoals, ...sharedGoals];

  const holdings: Holding[] = [
    {
      id: 'w_hld_1',
      ownerId: uid,
      assetClass: 'stocks',
      name: 'Vanguard FTSE All-World High Dividend Yield UCITS ETF — Accumulating Class (Ireland Domiciled)',
      symbol: 'VANGUARD-SP500-UCITS',
      quantity: 1425.123456,
      unitPrice: 8945.5,
      costBasis: 14800000,
      apr: 0,
      institution: 'Interactive Brokers Ireland Limited — Institutional Custody Account',
      note: 'Negative unrealized return (-13.9%) + 6-decimal fractional shares',
    },
    {
      id: 'w_hld_2',
      ownerId: uid,
      assetClass: 'crypto',
      name: 'Ethereum Staked Treasury Position (bartholomew.fitzgerald@northwind-industries-holdings.example.com)',
      symbol: 'STETH-WRAPPED',
      quantity: 28.45,
      unitPrice: 185000,
      costBasis: 14700000,
      apr: 3.8,
      institution: 'Ledger Enterprise Multi-Sig',
      note: 'Large drawdown (-64.2%)',
    },
    {
      id: 'w_hld_3',
      ownerId: uid,
      assetClass: 'real_estate',
      name: 'Bonifacio Global City Penthouse & Two Basement Parking Titles — High Street South Corporate Plaza',
      symbol: 'BGC-PH04',
      quantity: 1,
      unitPrice: 48920450.75,
      costBasis: 35000000,
      apr: 0,
      institution: 'Registry of Deeds Taguig',
      note: 'Appraised Q3 valuation',
    },
    {
      id: 'w_hld_4',
      ownerId: uid,
      assetClass: 'cash',
      name: 'Pag-IBIG MP2 Dividend Ladder (Zero Cost Basis Test)',
      symbol: 'MP2',
      quantity: 1,
      unitPrice: 1284000,
      costBasis: 0,
      apr: 7.05,
      institution: 'Pag-IBIG Fund',
      note: 'Cost basis 0 falls back to APY line',
    },
    {
      id: 'w_hld_5',
      ownerId: uid,
      assetClass: 'debt',
      name: 'Commercial Real Estate Mortgage & Bridge Facility — Northwind Holdings Corporate Credit Line',
      symbol: 'MORTGAGE-BPI',
      quantity: 1,
      unitPrice: 9450000,
      costBasis: 0,
      apr: 6.75,
      institution: 'Bank of the Philippine Islands',
      note: 'Large liability row',
    },
  ];

  const snapshots: NetWorthSnapshot[] = Array.from({length: 12}, (_, i) => {
    const mk = shiftMonthKey(curMonth, -(11 - i));
    const wave = i % 3 === 0 ? -4200000 : i * 2850000;
    const totalAssets = 85000000 + wave;
    const totalLiabilities = 10500000;
    return {
      id: `w_snap_${i}`,
      ownerId: uid,
      monthKey: mk,
      totalAssets,
      totalLiabilities,
      netWorth: totalAssets - totalLiabilities,
    };
  });

  const creditCards: CreditCard[] = [
    {
      id: 'w_cc_1',
      ownerId: uid,
      name: 'BPI Visa Signature Infinite Priority Rewards Card',
      issuer: 'Bank of the Philippine Islands',
      creditLimit: 1000000,
      statementBalance: 1420000,
      currency: 'PHP',
      statementDay: 12,
      dueDay: 2,
      note: 'Over-limit 142% utilization',
    },
    {
      id: 'w_cc_2',
      ownerId: uid,
      name: 'Metropolitan Bank & Trust Co. World Mastercard Priority Private Wealth Signature',
      issuer: 'northwind-industries-holdings-cardservices.example.com',
      creditLimit: 2500000,
      statementBalance: 0,
      currency: 'PHP',
      statementDay: 20,
      dueDay: 10,
      note: 'Zero balance + long unbreakable issuer https://example.com/cards/9f8e7d6c5b4a',
    },
    {
      id: 'w_cc_3',
      ownerId: uid,
      name: 'C',
      issuer: '',
      creditLimit: 500,
      statementBalance: 120,
      currency: 'USD',
      statementDay: 5,
      dueDay: 25,
      note: '',
    },
  ];

  const loans: Loan[] = [
    {
      id: 'w_loan_1',
      ownerId: uid,
      name: 'Northwind Equipment Financing Tranche B',
      provider: 'BDO Unibank',
      remainingBalance: 985000,
      monthlyInstallment: 48500,
      remainingMonths: 24,
      monthlyFeePercent: 1.25,
      dueDay: 15,
      currency: 'PHP',
      note: '',
    },
    {
      id: 'w_loan_2',
      ownerId: uid,
      name: 'Commercial Real Estate & Condominium Acquisition Bridge Loan — Taguig Tranche A1',
      provider: 'northwind-credit-holdings.example.com',
      remainingBalance: 12345678.9,
      monthlyInstallment: 45000,
      remainingMonths: 120,
      monthlyFeePercent: 2.5,
      dueDay: 28,
      currency: 'PHP',
      note: longNote230,
    },
    {
      id: 'w_loan_3',
      ownerId: uid,
      name: 'L',
      provider: '',
      remainingBalance: 15000,
      monthlyInstallment: 15000,
      remainingMonths: 1,
      monthlyFeePercent: 0,
      dueDay: 1,
      currency: 'PHP',
      note: '',
    },
  ];

  const insurancePolicies: InsurancePolicy[] = [
    {
      id: 'w_ins_1',
      ownerId: uid,
      name: 'Global Executive Health & Critical Illness Umbrella Policy',
      provider: 'AIA Philippines',
      policyType: 'health',
      coverageAmount: 25000000,
      premiumAmount: 18500,
      cycle: 'monthly',
      renewalDate: isoWithDayOffset(45),
      currency: 'PHP',
      note: '',
    },
    {
      id: 'w_ins_2',
      ownerId: uid,
      name: 'Paramètres de confidentialité et de sécurité — Corporate Directors Liability Policy',
      provider: 'Sun Life of Canada (Philippines) Inc. — Institutional Broking',
      policyType: 'life',
      coverageAmount: 100000000,
      premiumAmount: 245000,
      cycle: 'semiannual',
      renewalDate: isoWithDayOffset(-5),
      currency: 'PHP',
      note: longNote230,
    },
    {
      id: 'w_ins_3',
      ownerId: uid,
      name: 'I',
      provider: '',
      policyType: 'property',
      coverageAmount: 500000,
      premiumAmount: 0,
      cycle: 'yearly',
      renewalDate: isoWithDayOffset(5),
      currency: 'PHP',
      note: '',
    },
  ];

  const forexPositions: ForexPosition[] = [
    {
      id: 'w_fx_1',
      foreignCurrency: 'EUR',
      quoteCurrency: 'PHP',
      amount: 18500,
      entryRate: 62.4,
      location: 'Wise EUR Jar',
      note: '',
      ownerId: uid,
    },
    {
      id: 'w_fx_2',
      foreignCurrency: 'VND',
      quoteCurrency: 'USD',
      amount: 250000000,
      entryRate: 0.0000394,
      location: 'https://treasury.northwind-industries-holdings.example.com/fx/settlement-vault-vnd',
      note: longNote230,
      ownerId: uid,
    },
    {
      id: 'w_fx_3',
      foreignCurrency: 'USDT',
      quoteCurrency: 'PHP',
      amount: 123456.78,
      entryRate: 58.95,
      location: 'Ledger Multi-Sig Cold Storage',
      note: '',
      ownerId: uid,
    },
    {
      id: 'w_fx_4',
      foreignCurrency: 'JPY',
      quoteCurrency: 'PHP',
      amount: 98500000,
      entryRate: 0.37,
      location: '',
      note: '',
      ownerId: uid,
    },
  ];

  const savingsTargets: SavingsTarget[] = [
    {
      id: 'w_st_cur',
      ownerId: uid,
      monthKey: curMonth,
      mode: 'percent',
      value: 25,
    },
  ];

  return {
    user,
    profile,
    accounts: [...personalAccounts, ...sharedAccounts],
    personalAccounts,
    sharedAccounts,
    pockets,
    categoryGroups,
    categories,
    transactions,
    personalTransactions,
    sharedTransactions,
    recurringItems: [...personalRecurringItems, ...sharedRecurringItems],
    personalRecurringItems,
    sharedRecurringItems,
    goals,
    personalGoals,
    sharedGoals,
    holdings,
    snapshots,
    savingsTargets,
    creditCards,
    loans,
    receivables: [
      {
        id: 'w_rec_1',
        ownerId: uid,
        personName: 'Aleksandra Wiśniewska-Kowalczyk',
        description:
          'Q4 Client Offsite Hotel & Airport Transfer Reimbursement — Bonifacio Global City',
        amount: 12345678.9,
        currency: 'PHP',
        date: twelveDaysAgo,
        dueDate: twoDaysAgo,
        status: 'open',
        note: longNote230,
      },
      {
        id: 'w_rec_2',
        ownerId: uid,
        personName: 'Christopher Alexander Montgomery III',
        description:
          'https://example.com/workspaces/acme/projects/q3-launch/docs/9f8e7d6c5b4a?tab=comments',
        amount: 0.1 + 0.2,
        currency: 'PHP',
        date: yesterday,
        dueDate: today,
        status: 'open',
        note: 'Tests suffix initials (CI bug) + floating point 0.1+0.2 + long URL',
      },
      {
        id: 'w_rec_3',
        ownerId: uid,
        personName: '🦊 Fox',
        description: 'bartholomew.fitzgerald@northwind-industries-holdings.example.com',
        amount: 14850.75,
        currency: 'USD',
        date: threeDaysAgo,
        dueDate: futureDate,
        status: 'open',
        note: 'Tests emoji-first surrogate pair initials + unbreakable email',
      },
      {
        id: 'w_rec_4',
        ownerId: uid,
        personName: '👩🏽‍💻 Priya',
        description: 'Benachrichtigungseinstellungen',
        amount: 98500000,
        currency: 'JPY',
        date: fiveDaysAgo,
        dueDate: isoWithDayOffset(14),
        status: 'open',
        note: 'Tests ZWJ emoji sequence + German compound + large JPY',
      },
      {
        id: 'w_rec_5',
        ownerId: uid,
        personName: 'Đặng Thị Ngọc Hân',
        description: '<script>alert(1)</script> &amp; **bold**',
        amount: 4250,
        currency: 'PHP',
        date: today,
        status: 'open',
        note: '',
      },
      {
        id: 'w_rec_6',
        ownerId: uid,
        personName: 'J',
        description: '',
        amount: 1,
        currency: 'PHP',
        date: today,
        status: 'open',
        note: '',
      },
      {
        id: 'w_rec_7',
        ownerId: uid,
        personName: 'نور الهدى عبد الرحمن',
        description: 'Paramètres de confidentialité et de sécurité — Shared Dinner',
        amount: 64200,
        currency: 'PHP',
        date: twelveDaysAgo,
        settledDate: yesterday,
        settledAccountId: 'w_acc_long',
        settledAccountName:
          'Bank of the Philippine Islands — Priority Wealth Multi-Currency Payroll Checking',
        status: 'settled',
        note: 'RTL name + long settled account name',
      },
      {
        id: 'w_rec_8',
        ownerId: uid,
        personName: '  Sam   Lee ',
        description: 'USDT Desk Settlement',
        amount: 1284.5,
        currency: 'USDT',
        date: fiveDaysAgo,
        settledDate: today,
        settledAccountId: 'w_acc_usdt',
        settledAccountName: 'Tether Treasury Reserve (Multi-Sig Cold Storage)',
        status: 'settled',
        note: 'Extra spaces in name + non-ISO USDT',
      },
    ],
    insurancePolicies,
    forexPositions,
    spaces,
    activeSpaceId: spaceId1,
    togetherSpace: spaces[0],
    spaceMembers: memberSeeds.map((m) => ({
      uid: m.uid,
      name: m.name,
      role: m.role,
      isMe: m.uid === uid,
    })),
    partnerName: '🦊 Fox +8',
    currency: 'PHP',
    enabledModules: ['investments', 'credit_cards', 'loans', 'insurance'],
    activeModules: ['investments', 'credit_cards', 'loans', 'insurance'],
  };
}

function buildEmptyFixture(): BreakUiFixture {
  const uid = 'empty_user';
  return {
    user: {
      uid,
      email: 'empty@example.com',
      displayName: 'Alex Santos',
      photoURL: null,
    },
    profile: {
      uid,
      displayName: 'Alex Santos',
      nameConfirmed: true,
      currency: 'PHP',
      theme: 'light',
      onboardingComplete: true,
      privacyMode: false,
      enabledModules: ['investments', 'credit_cards', 'loans', 'insurance'],
    },
    accounts: [],
    personalAccounts: [],
    sharedAccounts: [],
    pockets: [],
    categoryGroups: [],
    categories: [],
    transactions: [],
    personalTransactions: [],
    sharedTransactions: [],
    recurringItems: [],
    personalRecurringItems: [],
    sharedRecurringItems: [],
    goals: [],
    personalGoals: [],
    sharedGoals: [],
    holdings: [],
    snapshots: [],
    savingsTargets: [],
    creditCards: [],
    loans: [],
    receivables: [],
    insurancePolicies: [],
    forexPositions: [],
    spaces: [],
    activeSpaceId: '',
    togetherSpace: null,
    spaceMembers: [],
    partnerName: null,
    currency: 'PHP',
    enabledModules: ['investments', 'credit_cards', 'loans', 'insurance'],
    activeModules: ['investments', 'credit_cards', 'loans', 'insurance'],
  };
}

function buildOneFixture(): BreakUiFixture {
  const uid = 'one_user';
  const spaceId = 'space_one';
  const curMonth = getCurrentMonthKey();
  const tomorrow = isoWithDayOffset(1);

  const account: Account = {
    id: 'one_acc',
    ownerId: uid,
    name: 'Main Wallet',
    preset: 'gotyme',
    accountType: 'bank',
    currency: 'PHP',
    balance: 1000,
    institution: 'GoTyme Bank',
    color: 'teal',
    note: '',
    scope: 'mine',
  };

  const categoryGroup: CategoryGroup = {
    id: 'one_grp',
    ownerId: uid,
    name: 'Living Expenses',
    groupType: 'expense',
    color: 'amber',
    icon: 'utensils',
    sortOrder: 0,
  };

  const category: BudgetCategory = {
    id: 'one_cat',
    ownerId: uid,
    name: 'Food & Dining',
    monthlyLimit: 5000,
    color: 'amber',
    icon: 'utensils',
    groupId: 'one_grp',
    categoryType: 'expense',
  };

  const tx: Transaction = {
    id: 'one_tx',
    ownerId: uid,
    type: 'expense',
    amount: 250,
    categoryId: 'one_cat',
    categoryName: 'Food & Dining',
    merchant: 'Neighborhood Bakery',
    note: 'Single item check',
    date: getTodayISO(),
    monthKey: curMonth,
    accountId: 'one_acc',
    accountName: 'Main Wallet',
    currency: 'PHP',
    tags: ['solo'],
    loggedByName: 'Jo',
    scope: 'mine',
  };

  const rec: RecurringItem = {
    id: 'one_rec',
    ownerId: uid,
    title: 'Internet Plan',
    type: 'expense',
    amount: 1500,
    currency: 'PHP',
    cadence: 'monthly',
    nextDueDate: tomorrow,
    categoryId: 'one_cat',
    categoryName: 'Food & Dining',
    accountId: 'one_acc',
    accountName: 'Main Wallet',
    status: 'active',
    note: '',
    loggedByName: 'Jo',
    scope: 'mine',
  };

  const holding: Holding = {
    id: 'one_hld',
    ownerId: uid,
    assetClass: 'stocks',
    name: 'Global Equity Index ETF',
    symbol: 'VT',
    quantity: 1,
    unitPrice: 6500,
    costBasis: 6000,
    apr: 0,
    institution: 'IBKR',
    note: '',
  };

  const goal: Goal = {
    id: 'one_goal',
    ownerId: uid,
    name: 'Emergency Buffer',
    targetAmount: 10000,
    currentAmount: 1000,
    currency: 'PHP',
    targetDate: isoWithDayOffset(90),
    linkedAccountId: 'one_acc',
    status: 'active',
    color: 'sage',
    icon: 'sparkles',
    note: '',
    scope: 'mine',
  };

  const space: TogetherSpace = {
    id: spaceId,
    name: 'Solo Space',
    createdBy: uid,
    memberIds: [uid],
    memberNames: {[uid]: 'Jo'},
    memberRoles: {[uid]: 'owner'},
    primaryCurrency: 'PHP',
    inviteCode: 'ONE001',
    status: 'active',
  };

  return {
    user: {uid, email: 'a@b.test', displayName: 'Jo', photoURL: null},
    profile: {
      uid,
      displayName: 'Jo',
      nameConfirmed: true,
      currency: 'PHP',
      theme: 'light',
      onboardingComplete: true,
      privacyMode: false,
      enabledModules: ['investments', 'credit_cards', 'loans', 'insurance'],
      routines: [
        {
          id: 'one_rtn',
          name: 'Morning Commute',
          icon: 'bus',
          color: 'sky',
          legs: [
            {
              id: 'one_leg_1',
              label: 'MRT-3 Tap',
              amount: 28,
              categoryId: 'one_cat',
              accountId: 'one_acc',
              tags: ['commute'],
            },
          ],
        },
      ],
      togetherSpaceId: spaceId,
      joinedSpaceIds: [spaceId],
      activeSpaceId: spaceId,
    },
    accounts: [account],
    personalAccounts: [account],
    sharedAccounts: [],
    pockets: [{id: 'one_pkt', ownerId: uid, accountId: 'one_acc', name: 'Reserve', balance: 500, targetAmount: 2000, note: ''}],
    categoryGroups: [categoryGroup],
    categories: [category],
    transactions: [tx],
    personalTransactions: [tx],
    sharedTransactions: [],
    recurringItems: [rec],
    personalRecurringItems: [rec],
    sharedRecurringItems: [],
    goals: [goal],
    personalGoals: [goal],
    sharedGoals: [],
    holdings: [holding],
    snapshots: [{id: 'one_snap', ownerId: uid, monthKey: shiftMonthKey(curMonth, -1), totalAssets: 7500, totalLiabilities: 0, netWorth: 7500}],
    savingsTargets: [],
    creditCards: [
      {
        id: 'one_cc',
        ownerId: uid,
        name: 'Primary Everyday Card',
        issuer: 'BPI',
        creditLimit: 50000,
        statementBalance: 4500,
        currency: 'PHP',
        statementDay: 10,
        dueDay: 28,
        note: '',
      },
    ],
    loans: [
      {
        id: 'one_loan',
        ownerId: uid,
        name: 'Single Gadget Installment',
        provider: 'Bank',
        remainingBalance: 12000,
        monthlyInstallment: 12000,
        remainingMonths: 1,
        monthlyFeePercent: 0,
        dueDay: 15,
        currency: 'PHP',
        note: '',
      },
    ],
    receivables: [
      {
        id: 'one_rec_item',
        ownerId: uid,
        personName: 'Jo',
        description: 'Coffee Split',
        amount: 150,
        currency: 'PHP',
        date: getTodayISO(),
        dueDate: tomorrow,
        status: 'open',
        note: '',
      },
    ],
    insurancePolicies: [
      {
        id: 'one_ins',
        ownerId: uid,
        name: 'Personal Term Coverage',
        provider: 'AIA',
        policyType: 'life',
        coverageAmount: 1000000,
        premiumAmount: 1500,
        cycle: 'monthly',
        renewalDate: isoWithDayOffset(30),
        currency: 'PHP',
        note: '',
      },
    ],
    forexPositions: [
      {
        id: 'one_fx',
        ownerId: uid,
        foreignCurrency: 'USD',
        quoteCurrency: 'PHP',
        amount: 200,
        entryRate: 56.5,
        location: 'Travel Cash',
        note: '',
      },
    ],
    spaces: [space],
    activeSpaceId: spaceId,
    togetherSpace: space,
    spaceMembers: [{uid, name: 'Jo', role: 'owner', isMe: true}],
    partnerName: null,
    currency: 'PHP',
    enabledModules: ['investments', 'credit_cards', 'loans', 'insurance'],
    activeModules: ['investments', 'credit_cards', 'loans', 'insurance'],
  };
}

function buildHugeFixture(): BreakUiFixture {
  const base = buildDemoFixture();
  const uid = base.user.uid;
  const curMonth = getCurrentMonthKey();

  const accounts: Account[] = Array.from({length: 15}, (_, i) => ({
    id: `h_acc_${i}`,
    ownerId: uid,
    name: `Checking & Reserve Account #${i + 1}`,
    preset: i % 2 === 0 ? 'gotyme' : 'bpi',
    accountType: i % 5 === 0 ? 'ewallet' : 'bank',
    currency: 'PHP',
    balance: 25000 + i * 14500,
    institution: `Institution ${i + 1}`,
    color: 'teal',
    note: '',
    scope: 'mine',
  }));

  const categories: BudgetCategory[] = [
    ...base.categories,
    {id: 'h_cat_8', ownerId: uid, name: 'Utilities & Fiber', monthlyLimit: 10000, color: 'sky', icon: 'zap', categoryType: 'expense'},
    {id: 'h_cat_9', ownerId: uid, name: 'Insurance & Taxes', monthlyLimit: 15000, color: 'slate', icon: 'briefcase', categoryType: 'expense'},
    {id: 'h_cat_10', ownerId: uid, name: 'Education & Books', monthlyLimit: 6000, color: 'indigo', icon: 'sparkles', categoryType: 'expense'},
    {id: 'h_cat_11', ownerId: uid, name: 'Pets & Home Care', monthlyLimit: 5000, color: 'rose', icon: 'heart', categoryType: 'expense'},
  ];

  const expenseCats = categories.filter((c) => c.categoryType !== 'income');
  const merchants = [
    'GrabFood Delivery',
    'Landers Superstore',
    'Meralco Power',
    'Starbucks Reserve',
    'Mercury Drug',
    'Shell V-Power',
    'Uniqlo BGC',
    'Amazon Web Services',
    'Globe Telecom',
    'Jollibee Drive-Thru',
  ];
  const tagsPool = ['groceries', 'commute', 'bills', 'dining', 'work', 'travel', 'health', 'home'];

  const transactions: Transaction[] = [];
  for (let i = 0; i < 1200; i++) {
    // Concentrate 180 rows in current month, spread rest across last 365 days
    const dayOffset = i < 180 ? -(i % 24) : -((i * 11) % 360);
    const date = isoWithDayOffset(dayOffset);
    const monthKey = date.slice(0, 7);
    const isIncome = i % 19 === 0;
    const cat = isIncome ? categories[0] : expenseCats[i % expenseCats.length];
    const acc = accounts[i % accounts.length];
    transactions.push({
      id: `h_tx_${i}`,
      ownerId: uid,
      type: isIncome ? 'income' : 'expense',
      amount: isIncome ? 48000 + (i % 5) * 4000 : 185 + ((i * 137) % 4800),
      categoryId: cat.id,
      categoryName: cat.name,
      merchant: isIncome ? `Payroll / Client Payout #${i}` : `${merchants[i % merchants.length]} #${(i % 40) + 1}`,
      note: i % 3 === 0 ? `Receipt ref #${10000 + i}` : '',
      date,
      monthKey,
      accountId: acc.id,
      accountName: acc.name,
      currency: 'PHP',
      tags: i % 2 === 0 ? [tagsPool[i % tagsPool.length]] : [],
      loggedByName: i % 4 === 0 ? 'Sam Reyes' : 'Alex Santos',
      scope: i % 4 === 0 ? 'together' : 'mine',
      spaceId: i % 4 === 0 ? base.activeSpaceId : undefined,
    });
  }
  transactions.sort((a, b) => b.date.localeCompare(a.date));

  const holdings: Holding[] = Array.from({length: 25}, (_, i) => ({
    id: `h_hld_${i}`,
    ownerId: uid,
    assetClass: i % 5 === 4 ? 'debt' : i % 5 === 3 ? 'real_estate' : i % 5 === 2 ? 'cash' : i % 5 === 1 ? 'crypto' : 'stocks',
    name: `Portfolio Position #${i + 1}`,
    symbol: `SYM${i + 1}`,
    quantity: i % 5 <= 1 ? 10 + i * 2.5 : 1,
    unitPrice: i % 5 <= 1 ? 3200 + i * 450 : 65000 + i * 12000,
    costBasis: i % 5 <= 1 ? (10 + i * 2.5) * 2900 : 60000,
    apr: i % 5 === 2 ? 6.5 : 0,
    institution: `Broker ${i % 4}`,
    note: '',
  }));

  const snapshots: NetWorthSnapshot[] = Array.from({length: 60}, (_, i) => {
    const mk = shiftMonthKey(curMonth, -(59 - i));
    const totalAssets = 420000 + i * 32000 + (i % 4 === 0 ? -25000 : 12000);
    const totalLiabilities = 60000;
    return {
      id: `h_snap_${i}`,
      ownerId: uid,
      monthKey: mk,
      totalAssets,
      totalLiabilities,
      netWorth: totalAssets - totalLiabilities,
    };
  });

  const recurringItems: RecurringItem[] = Array.from({length: 24}, (_, i) => ({
    id: `h_rec_${i}`,
    ownerId: uid,
    title: `Scheduled Bill #${i + 1}`,
    type: 'expense',
    amount: 950 + i * 420,
    currency: 'PHP',
    cadence: 'monthly',
    nextDueDate: isoWithDayOffset(i % 28),
    categoryId: expenseCats[i % expenseCats.length].id,
    categoryName: expenseCats[i % expenseCats.length].name,
    accountId: accounts[0].id,
    accountName: accounts[0].name,
    status: 'active',
    note: '',
    loggedByName: 'Alex Santos',
    scope: 'mine',
  }));

  const pockets: Pocket[] = Array.from({length: 20}, (_, i) => ({
    id: `h_pkt_${i}`,
    ownerId: uid,
    accountId: accounts[i % accounts.length].id,
    name: `Reserve Pocket #${i + 1}`,
    balance: 15000 + i * 2500,
    targetAmount: 80000 + i * 5000,
    note: '',
  }));

  const goals: Goal[] = Array.from({length: 15}, (_, i) => ({
    id: `h_goal_${i}`,
    ownerId: uid,
    name: `Savings Milestone #${i + 1}`,
    targetAmount: 250000 + i * 50000,
    currentAmount: 85000 + i * 20000,
    currency: 'PHP',
    targetDate: isoInMonth(shiftMonthKey(curMonth, (i % 12) + 1), 15),
    linkedAccountId: accounts[i % accounts.length].id,
    status: 'active',
    color: 'indigo',
    icon: 'sparkles',
    note: '',
    scope: 'mine',
  }));

  const creditCards: CreditCard[] = Array.from({length: 8}, (_, i) => ({
    id: `h_cc_${i}`,
    ownerId: uid,
    name: `Credit Card #${i + 1}`,
    issuer: `Bank ${i + 1}`,
    creditLimit: 150000 + i * 50000,
    statementBalance: 18000 + i * 12500,
    currency: 'PHP',
    statementDay: (i % 25) + 1,
    dueDay: ((i + 12) % 25) + 1,
    note: '',
  }));

  const loans: Loan[] = Array.from({length: 8}, (_, i) => ({
    id: `h_loan_${i}`,
    ownerId: uid,
    name: `Installment Facility #${i + 1}`,
    provider: `Lender ${i + 1}`,
    remainingBalance: 90000 + i * 45000,
    monthlyInstallment: 4500 + i * 1500,
    remainingMonths: 12 + i * 6,
    monthlyFeePercent: 0.75 + (i % 3) * 0.25,
    dueDay: (i % 25) + 1,
    currency: 'PHP',
    note: '',
  }));

  const insurancePolicies: InsurancePolicy[] = Array.from({length: 8}, (_, i) => ({
    id: `h_ins_${i}`,
    ownerId: uid,
    name: `Protection Policy #${i + 1}`,
    provider: `Insurer ${i + 1}`,
    policyType: (['life', 'health', 'auto', 'property', 'travel'] as const)[i % 5],
    coverageAmount: 2000000 + i * 1000000,
    premiumAmount: 2500 + i * 1200,
    cycle: (['monthly', 'quarterly', 'semiannual', 'yearly'] as const)[i % 4],
    renewalDate: isoWithDayOffset(15 + i * 20),
    currency: 'PHP',
    note: '',
  }));

  const fxPairs: {fc: CurrencyCode; qc: CurrencyCode; amt: number; rate: number}[] = [
    {fc: 'USD', qc: 'PHP', amt: 1500, rate: 57.2},
    {fc: 'EUR', qc: 'PHP', amt: 1200, rate: 62.1},
    {fc: 'JPY', qc: 'PHP', amt: 150000, rate: 0.37},
    {fc: 'SGD', qc: 'PHP', amt: 900, rate: 43.1},
    {fc: 'GBP', qc: 'PHP', amt: 600, rate: 73.4},
  ];
  const forexPositions: ForexPosition[] = Array.from({length: 10}, (_, i) => {
    const p = fxPairs[i % fxPairs.length];
    return {
      id: `h_fx_${i}`,
      ownerId: uid,
      foreignCurrency: p.fc,
      quoteCurrency: p.qc,
      amount: p.amt + i * 150,
      entryRate: p.rate,
      location: `FX Wallet #${i + 1}`,
      note: '',
    };
  });

  return {
    ...base,
    accounts,
    personalAccounts: accounts,
    sharedAccounts: [],
    pockets,
    categories,
    transactions,
    personalTransactions: transactions.filter((t) => t.scope !== 'together'),
    sharedTransactions: transactions.filter((t) => t.scope === 'together'),
    recurringItems,
    personalRecurringItems: recurringItems,
    goals,
    personalGoals: goals,
    creditCards,
    loans,
    receivables: Array.from({length: 40}, (_, i) => ({
      id: `h_rec_${i}`,
      ownerId: uid,
      personName: `Contact #${i + 1}`,
      description: `Shared Split #${i + 1}`,
      amount: 450 + i * 275,
      currency: 'PHP' as CurrencyCode,
      date: isoWithDayOffset(-(i % 20)),
      dueDate: i < 30 ? isoWithDayOffset((i % 14) - 4) : undefined,
      status: i < 30 ? ('open' as const) : ('settled' as const),
      settledDate: i >= 30 ? isoWithDayOffset(-(i % 5)) : undefined,
      settledAccountName: i >= 30 ? accounts[0].name : undefined,
      note: i % 3 === 0 ? `Split note #${i + 1}` : '',
    })),
    insurancePolicies,
    forexPositions,
    holdings,
    snapshots,
  };
}

export function buildBreakUiFixture(mode: BreakUiMode): BreakUiFixture {
  switch (mode) {
    case 'demo':
      return buildDemoFixture();
    case 'worst':
      return buildWorstFixture();
    case 'empty':
      return buildEmptyFixture();
    case 'one':
      return buildOneFixture();
    case 'huge':
      return buildHugeFixture();
  }
}
