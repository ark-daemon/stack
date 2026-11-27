import {
  getCurrentMonthKey,
  getTodayISO,
  shiftMonthKey,
} from './format';
import {
  buildHistoricalSnapshots,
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
    enabledModules: ['credit_cards', 'loans', 'insurance', 'forex'],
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

  const personalTransactions: Transaction[] = SAMPLE_TRANSACTIONS.map((tx) => {
    const date = isoInMonth(curMonth, tx.dayOffset);
    return {
      id: tx.id,
      ownerId: uid,
      type: tx.type,
      amount: tx.amount,
      categoryId: tx.categoryId,
      categoryName: tx.categoryName,
      merchant: tx.merchant,
      note: tx.note,
      date,
      monthKey: curMonth,
      accountId: tx.accountId,
      accountName: tx.accountName,
      toAccountId: tx.toAccountId,
      toAccountName: tx.toAccountName,
      toAmount: tx.toAmount,
      toCurrency: tx.toCurrency,
      currency: tx.currency,
      tags: tx.tags,
      loggedByName: 'Alex Santos',
      scope: 'mine',
    };
  });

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
      date: isoWithDayOffset(-1),
      monthKey: curMonth,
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

  const transactions = [...personalTransactions, ...sharedTransactions].sort((a, b) =>
    b.date.localeCompare(a.date)
  );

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
    activeModules: ['credit_cards', 'loans', 'insurance', 'forex'],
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
    enabledModules: ['credit_cards', 'loans', 'insurance', 'forex'],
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
  ];

  const categoryGroups: CategoryGroup[] = [
    {id: 'w_grp_inc', ownerId: uid, name: 'Income', groupType: 'income', color: 'sage', icon: 'briefcase', sortOrder: 0},
    {id: 'w_grp_exp', ownerId: uid, name: 'Operating & Living Expenses', groupType: 'expense', color: 'indigo', icon: 'layers', sortOrder: 1},
  ];

  const categories: BudgetCategory[] = [
    {id: 'w_cat_salary', ownerId: uid, name: 'Executive Compensation & Retainers', monthlyLimit: 0, color: 'sage', icon: 'briefcase', groupId: 'w_grp_inc', categoryType: 'income'},
    {id: 'w_cat_fr', ownerId: uid, name: 'Paramètres de confidentialité et de sécurité', monthlyLimit: 250000, color: 'indigo', icon: 'home', groupId: 'w_grp_exp', categoryType: 'expense'},
    {id: 'w_cat_vi', ownerId: uid, name: 'Đặng Thị Ngọc Hân Wellness & Medical Care', monthlyLimit: 80000, color: 'teal', icon: 'heart', groupId: 'w_grp_exp', categoryType: 'expense'},
    {id: 'w_cat_de', ownerId: uid, name: 'Benachrichtigungseinstellungen', monthlyLimit: 45000, color: 'amber', icon: 'zap', groupId: 'w_grp_exp', categoryType: 'expense'},
    {id: 'w_cat_xss', ownerId: uid, name: '<script>alert(1)</script> & Misc', monthlyLimit: 25000, color: 'rose', icon: 'sparkles', groupId: 'w_grp_exp', categoryType: 'expense'},
    {id: 'w_cat_food', ownerId: uid, name: 'Food, Groceries & Weekly Household Provisioning', monthlyLimit: 60000, color: 'amber', icon: 'utensils', groupId: 'w_grp_exp', categoryType: 'expense'},
    {id: 'w_cat_trans', ownerId: uid, name: 'Transport & Commute', monthlyLimit: 30000, color: 'sky', icon: 'car', groupId: 'w_grp_exp', categoryType: 'expense'},
    {id: 'w_cat_travel', ownerId: uid, name: 'Travel & International Flights', monthlyLimit: 120000, color: 'plum', icon: 'plane', groupId: 'w_grp_exp', categoryType: 'expense'},
    {id: 'w_cat_subs', ownerId: uid, name: 'Subscriptions & Cloud Infrastructure', monthlyLimit: 20000, color: 'slate', icon: 'layers', groupId: 'w_grp_exp', categoryType: 'expense'},
    {id: 'w_cat_gifts', ownerId: uid, name: 'Gifts & Charitable Donations', monthlyLimit: 15000, color: 'rose', icon: 'gift', groupId: 'w_grp_exp', categoryType: 'expense'},
    {id: 'w_cat_coffee', ownerId: uid, name: 'Coffee & Matcha', monthlyLimit: 12000, color: 'amber', icon: 'coffee', groupId: 'w_grp_exp', categoryType: 'expense'},
    {id: 'w_cat_a', ownerId: uid, name: 'A', monthlyLimit: 5000, color: 'sage', icon: 'shopping-bag', groupId: 'w_grp_exp', categoryType: 'expense'},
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
    ...Array.from({length: 14}, (_, idx) => ({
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

  const goals: Goal[] = [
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
  ];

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
    recurringItems: personalRecurringItems,
    personalRecurringItems,
    sharedRecurringItems: [],
    goals,
    personalGoals: goals,
    sharedGoals: [],
    holdings,
    snapshots,
    savingsTargets: [],
    creditCards,
    loans,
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
    enabledModules: ['credit_cards', 'loans', 'insurance', 'forex'],
    activeModules: ['credit_cards', 'loans', 'insurance', 'forex'],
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
      enabledModules: [],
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
    insurancePolicies: [],
    forexPositions: [],
    spaces: [],
    activeSpaceId: '',
    togetherSpace: null,
    spaceMembers: [],
    partnerName: null,
    currency: 'PHP',
    enabledModules: [],
    activeModules: [],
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

  const category: BudgetCategory = {
    id: 'one_cat',
    ownerId: uid,
    name: 'Food & Dining',
    monthlyLimit: 5000,
    color: 'amber',
    icon: 'utensils',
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
      enabledModules: [],
      togetherSpaceId: spaceId,
      joinedSpaceIds: [spaceId],
      activeSpaceId: spaceId,
    },
    accounts: [account],
    personalAccounts: [account],
    sharedAccounts: [],
    pockets: [{id: 'one_pkt', ownerId: uid, accountId: 'one_acc', name: 'Reserve', balance: 500, targetAmount: 2000, note: ''}],
    categoryGroups: [],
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
    creditCards: [],
    loans: [],
    insurancePolicies: [],
    forexPositions: [],
    spaces: [space],
    activeSpaceId: spaceId,
    togetherSpace: space,
    spaceMembers: [{uid, name: 'Jo', role: 'owner', isMe: true}],
    partnerName: null,
    currency: 'PHP',
    enabledModules: [],
    activeModules: [],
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

  return {
    ...base,
    accounts,
    personalAccounts: accounts,
    sharedAccounts: [],
    categories,
    transactions,
    personalTransactions: transactions.filter((t) => t.scope !== 'together'),
    sharedTransactions: transactions.filter((t) => t.scope === 'together'),
    recurringItems,
    personalRecurringItems: recurringItems,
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
