import {
  type AccountType,
  type AssetClass,
  type BillingCycle,
  type BudgetCategory,
  type CategoryColor,
  type CategoryIconKey,
  type CommuteStyle,
  type CurrencyCode,
  type GoalStatus,
  type InsurancePolicyType,
  type RecurringCadence,
  type TransactionType,
} from '../types/finance';
import {getCurrentMonthKey, getTodayISO, shiftIsoDate, shiftMonthKey} from './format';

/**
 * Resolves a static sample transaction dayOffset (1..28) into a valid local YYYY-MM-DD
 * date clamped strictly `<= todayISO` so seeded activity never creates future entries.
 */
export function resolveSeedTransactionDate(
  dayOffset: number,
  todayISO: string = getTodayISO()
): string {
  const [y, m, d] = todayISO.split('-').map(Number);
  if (!y || !m || !d) return todayISO;
  const curMonth = `${y}-${String(m).padStart(2, '0')}`;
  const safeOffset = Math.max(1, Math.min(28, Math.round(dayOffset)));
  if (d >= 17) {
    return `${curMonth}-${String(safeOffset).padStart(2, '0')}`;
  }
  if (d >= 10) {
    if (safeOffset < d - 2) {
      return `${curMonth}-${String(safeOffset).padStart(2, '0')}`;
    }
    const mappedDay =
      safeOffset >= 16 ? d - 1 : safeOffset >= 15 ? d - 2 : Math.max(1, d - 3);
    return `${curMonth}-${String(mappedDay).padStart(2, '0')}`;
  }
  const daysBack = Math.max(d >= 2 ? 1 : 0, 17 - safeOffset);
  return shiftIsoDate(todayISO, -daysBack);
}

export interface SeedAccount {
  id: string;
  name: string;
  preset: string;
  accountType: AccountType;
  currency: CurrencyCode;
  balance: number;
  institution: string;
  color: CategoryColor;
  note: string;
}

export interface SeedPocket {
  id: string;
  accountId: string;
  name: string;
  balance: number;
  targetAmount: number;
  note: string;
}

export interface SeedCategoryGroup {
  id: string;
  name: string;
  groupType: 'expense' | 'income';
  color: CategoryColor;
  icon: CategoryIconKey;
  sortOrder: number;
}

export interface SeedCategory {
  id: string;
  name: string;
  monthlyLimit: number;
  color: CategoryColor;
  icon: CategoryIconKey;
  groupId: string;
  categoryType: 'expense' | 'income';
}

export interface SeedTransaction {
  id: string;
  type: TransactionType;
  amount: number;
  categoryId: string;
  categoryName: string;
  merchant: string;
  note: string;
  accountId: string;
  accountName: string;
  toAccountId?: string;
  toAccountName?: string;
  toAmount?: number;
  toCurrency?: CurrencyCode;
  currency: CurrencyCode;
  tags: string[];
  dayOffset: number;
}

export interface SeedRecurringItem {
  id: string;
  title: string;
  type: 'expense' | 'income';
  amount: number;
  currency: CurrencyCode;
  cadence: RecurringCadence;
  dayOfMonth: number;
  categoryId: string;
  categoryName: string;
  accountId: string;
  accountName: string;
  note: string;
}

export interface SeedGoal {
  id: string;
  name: string;
  targetAmount: number;
  currentAmount: number;
  currency: CurrencyCode;
  monthsAhead: number;
  linkedAccountId?: string;
  status: GoalStatus;
  color: CategoryColor;
  icon: CategoryIconKey;
  note: string;
}

export interface SeedHolding {
  id: string;
  assetClass: AssetClass;
  name: string;
  symbol: string;
  quantity: number;
  unitPrice: number;
  costBasis: number;
  currency?: CurrencyCode;
  entryMode?: 'units' | 'lump_sum';
  apr: number;
  institution: string;
  note: string;
}

export const SAMPLE_CATEGORY_GROUPS: SeedCategoryGroup[] = [
  {id: 'grp_income', name: 'Income', groupType: 'income', color: 'sage', icon: 'briefcase', sortOrder: 0},
  {id: 'grp_essentials', name: 'Essentials', groupType: 'expense', color: 'sage', icon: 'home', sortOrder: 1},
  {id: 'grp_food', name: 'Food & Drinks', groupType: 'expense', color: 'amber', icon: 'utensils', sortOrder: 2},
  {id: 'grp_transport', name: 'Transport', groupType: 'expense', color: 'sky', icon: 'car', sortOrder: 3},
  {id: 'grp_lifestyle', name: 'Shopping & Leisure', groupType: 'expense', color: 'indigo', icon: 'shopping-bag', sortOrder: 4},
  {id: 'grp_health', name: 'Health & Travel', groupType: 'expense', color: 'teal', icon: 'heart', sortOrder: 5},
];

export const SAMPLE_ACCOUNTS: SeedAccount[] = [
  {
    id: 'acc_gotyme',
    name: 'GoTyme Bank',
    preset: 'gotyme',
    accountType: 'bank',
    currency: 'PHP',
    balance: 48500,
    institution: 'GoTyme Bank',
    color: 'teal',
    note: 'Everyday spending + Go Save pockets',
  },
  {
    id: 'acc_seabank',
    name: 'MariBank',
    preset: 'maribank',
    accountType: 'bank',
    currency: 'PHP',
    balance: 92400,
    institution: 'MariBank',
    color: 'coral',
    note: 'Daily interest liquid buffer',
  },
  {
    id: 'acc_gcash',
    name: 'GCash',
    preset: 'gcash',
    accountType: 'ewallet',
    currency: 'PHP',
    balance: 9850,
    institution: 'GCash',
    color: 'sky',
    note: 'QR payments, bills, and transfers',
  },
  {
    id: 'acc_maya',
    name: 'Maya',
    preset: 'maya',
    accountType: 'ewallet',
    currency: 'PHP',
    balance: 18200,
    institution: 'Maya Bank',
    color: 'sage',
    note: 'Online subscriptions and wallet',
  },
  {
    id: 'acc_cash',
    name: 'Physical Cash',
    preset: 'cash',
    accountType: 'cash',
    currency: 'PHP',
    balance: 4200,
    institution: 'Wallet',
    color: 'slate',
    note: 'Everyday bills & snacks',
  },
  {
    id: 'acc_bpi',
    name: 'BPI Payroll',
    preset: 'bpi',
    accountType: 'bank',
    currency: 'PHP',
    balance: 64300,
    institution: 'Bank of the Philippine Islands',
    color: 'rose',
    note: 'Primary payroll and auto-debit',
  },
];

export const SAMPLE_POCKETS: SeedPocket[] = [
  {
    id: 'pkt_emergency',
    accountId: 'acc_gotyme',
    name: 'Emergency Fund',
    balance: 120000,
    targetAmount: 250000,
    note: '6 months essential expenses',
  },
  {
    id: 'pkt_japan',
    accountId: 'acc_gotyme',
    name: 'Japan Trip Fund',
    balance: 42000,
    targetAmount: 85000,
    note: 'Autumn Kyoto & Tokyo getaway',
  },
  {
    id: 'pkt_tax',
    accountId: 'acc_seabank',
    name: 'Annual Renewals & Gifts',
    balance: 18500,
    targetAmount: 30000,
    note: 'Sinking fund for yearly bills',
  },
];

export const SAMPLE_CATEGORIES: SeedCategory[] = [
  {id: 'cat_salary', name: 'Salary', monthlyLimit: 0, color: 'sage', icon: 'briefcase', groupId: 'grp_income', categoryType: 'income'},
  {id: 'cat_housing', name: 'Housing & Bills', monthlyLimit: 24000, color: 'sage', icon: 'home', groupId: 'grp_essentials', categoryType: 'expense'},
  {id: 'cat_groceries', name: 'Food & Groceries', monthlyLimit: 18000, color: 'amber', icon: 'utensils', groupId: 'grp_food', categoryType: 'expense'},
  {id: 'cat_coffee', name: 'Coffee & Snacks', monthlyLimit: 4500, color: 'amber', icon: 'coffee', groupId: 'grp_food', categoryType: 'expense'},
  {id: 'cat_transport', name: 'Transport & Commute', monthlyLimit: 6500, color: 'sky', icon: 'car', groupId: 'grp_transport', categoryType: 'expense'},
  {id: 'cat_lifestyle', name: 'Shopping & Dates', monthlyLimit: 9000, color: 'indigo', icon: 'shopping-bag', groupId: 'grp_lifestyle', categoryType: 'expense'},
  {id: 'cat_wellness', name: 'Health & Fitness', monthlyLimit: 4500, color: 'teal', icon: 'heart', groupId: 'grp_health', categoryType: 'expense'},
  {id: 'cat_travel', name: 'Travel & Getaways', monthlyLimit: 6000, color: 'plum', icon: 'plane', groupId: 'grp_health', categoryType: 'expense'},
];

export const SAMPLE_TRANSACTIONS: SeedTransaction[] = [
  {
    id: 'tx_salary_1',
    type: 'income',
    amount: 52000,
    categoryId: 'cat_salary',
    categoryName: 'Salary',
    merchant: 'Payroll (15th Cutoff)',
    note: 'Kinsenas salary credit',
    accountId: 'acc_bpi',
    accountName: 'BPI Payroll',
    currency: 'PHP',
    tags: ['payroll'],
    dayOffset: 1,
  },
  {
    id: 'tx_rent',
    type: 'expense',
    amount: 18500,
    categoryId: 'cat_housing',
    categoryName: 'Housing & Bills',
    merchant: 'Condo Rent & Assoc Dues',
    note: 'Monthly lease',
    accountId: 'acc_bpi',
    accountName: 'BPI Payroll',
    currency: 'PHP',
    tags: ['bills', 'rent'],
    dayOffset: 2,
  },
  {
    id: 'tx_transfer_1',
    type: 'transfer',
    amount: 5000,
    categoryId: 'transfer',
    categoryName: 'Transfer',
    merchant: 'Transfer GoTyme Bank → Physical Cash',
    note: 'ATM withdrawal for weekly cash',
    accountId: 'acc_gotyme',
    accountName: 'GoTyme Bank',
    toAccountId: 'acc_cash',
    toAccountName: 'Physical Cash',
    toAmount: 5000,
    toCurrency: 'PHP',
    currency: 'PHP',
    tags: [],
    dayOffset: 3,
  },
  {
    id: 'tx_meralco',
    type: 'expense',
    amount: 3420,
    categoryId: 'cat_housing',
    categoryName: 'Housing & Bills',
    merchant: 'Meralco Electricity',
    note: 'Monthly power bill',
    accountId: 'acc_gcash',
    accountName: 'GCash',
    currency: 'PHP',
    tags: ['bills'],
    dayOffset: 4,
  },
  {
    id: 'tx_snr',
    type: 'expense',
    amount: 4850,
    categoryId: 'cat_groceries',
    categoryName: 'Food & Groceries',
    merchant: 'Landers Superstore',
    note: 'Weekly groceries & pantry',
    accountId: 'acc_gotyme',
    accountName: 'GoTyme Bank',
    currency: 'PHP',
    tags: ['groceries'],
    dayOffset: 5,
  },
  {
    id: 'tx_grab',
    type: 'expense',
    amount: 1240,
    categoryId: 'cat_transport',
    categoryName: 'Transport & Commute',
    merchant: 'Grab & Angkas Rides',
    note: 'Office commute',
    accountId: 'acc_gcash',
    accountName: 'GCash',
    currency: 'PHP',
    tags: ['commute'],
    dayOffset: 7,
  },
  {
    id: 'tx_date',
    type: 'expense',
    amount: 2650,
    categoryId: 'cat_lifestyle',
    categoryName: 'Shopping & Dates',
    merchant: 'BGC Dinner & Coffee',
    note: 'Weekend outing',
    accountId: 'acc_maya',
    accountName: 'Maya',
    currency: 'PHP',
    tags: ['weekend', 'food'],
    dayOffset: 9,
  },
  {
    id: 'tx_salary_2',
    type: 'income',
    amount: 52000,
    categoryId: 'cat_salary',
    categoryName: 'Salary',
    merchant: 'Payroll (30th Cutoff)',
    note: 'Second kinsenas credit',
    accountId: 'acc_bpi',
    accountName: 'BPI Payroll',
    currency: 'PHP',
    tags: ['payroll'],
    dayOffset: 15,
  },
  {
    id: 'tx_groceries_2',
    type: 'expense',
    amount: 3920,
    categoryId: 'cat_groceries',
    categoryName: 'Food & Groceries',
    merchant: 'SM Marketplace & Jollibee',
    note: 'Fresh produce and takeout',
    accountId: 'acc_gotyme',
    accountName: 'GoTyme Bank',
    currency: 'PHP',
    tags: ['food'],
    dayOffset: 16,
  },
];

export const SAMPLE_RECURRING: SeedRecurringItem[] = [
  {
    id: 'rec_rent',
    title: 'Condo Rent & Assoc Dues',
    type: 'expense',
    amount: 18500,
    currency: 'PHP',
    cadence: 'monthly',
    dayOfMonth: 5,
    categoryId: 'cat_housing',
    categoryName: 'Housing & Bills',
    accountId: 'acc_bpi',
    accountName: 'BPI Payroll',
    note: 'Auto-transfer every 5th',
  },
  {
    id: 'rec_internet',
    title: 'Converge Fiber Internet',
    type: 'expense',
    amount: 1625,
    currency: 'PHP',
    cadence: 'monthly',
    dayOfMonth: 20,
    categoryId: 'cat_housing',
    categoryName: 'Housing & Bills',
    accountId: 'acc_gcash',
    accountName: 'GCash',
    note: 'FiberX 1500 plan',
  },
  {
    id: 'rec_spotify',
    title: 'Spotify Family',
    type: 'expense',
    amount: 239,
    currency: 'PHP',
    cadence: 'monthly',
    dayOfMonth: 24,
    categoryId: 'cat_lifestyle',
    categoryName: 'Shopping & Dates',
    accountId: 'acc_maya',
    accountName: 'Maya',
    note: 'Music streaming subscription',
  },
];

export const SAMPLE_GOALS: SeedGoal[] = [
  {
    id: 'goal_ef',
    name: '6-Month Emergency Fund',
    targetAmount: 250000,
    currentAmount: 145000,
    currency: 'PHP',
    monthsAhead: 8,
    linkedAccountId: 'acc_gotyme',
    status: 'active',
    color: 'sage',
    icon: 'sparkles',
    note: 'Liquid safety net in high-yield digital banks',
  },
  {
    id: 'goal_travel',
    name: 'Autumn Japan Trip',
    targetAmount: 95000,
    currentAmount: 42000,
    currency: 'PHP',
    monthsAhead: 6,
    linkedAccountId: 'acc_gotyme',
    status: 'active',
    color: 'plum',
    icon: 'plane',
    note: 'Flights, JR Pass, hotels, and food budget',
  },
];

export const SAMPLE_HOLDINGS: SeedHolding[] = [
  {
    id: 'hld_voo',
    assetClass: 'etfs',
    name: 'Vanguard S&P 500 ETF',
    symbol: 'VOO',
    quantity: 8.5,
    unitPrice: 545,
    costBasis: 4050,
    currency: 'USD',
    entryMode: 'units',
    apr: 0,
    institution: 'GoTrade',
    note: 'Core US index ETF allocation',
  },
  {
    id: 'hld_psei',
    assetClass: 'stocks',
    name: 'AREIT Inc.',
    symbol: 'AREIT',
    quantity: 2400,
    unitPrice: 39.2,
    costBasis: 84000,
    currency: 'PHP',
    entryMode: 'units',
    apr: 0,
    institution: 'DragonFi',
    note: 'Philippine dividend REIT',
  },
  {
    id: 'hld_btc',
    assetClass: 'crypto',
    name: 'Bitcoin',
    symbol: 'BTC',
    quantity: 0.045,
    unitPrice: 91500,
    costBasis: 2950,
    currency: 'USD',
    entryMode: 'units',
    apr: 0,
    institution: 'Binance',
    note: 'Long-term BTC stack',
  },
  {
    id: 'hld_mp2',
    assetClass: 'govt_savings',
    name: 'Pag-IBIG MP2 Savings',
    symbol: 'MP2',
    quantity: 1,
    unitPrice: 145000,
    costBasis: 135000,
    currency: 'PHP',
    entryMode: 'lump_sum',
    apr: 7.05,
    institution: 'Pag-IBIG MP2',
    note: 'Tax-free 5-year dividend savings',
  },
];

export const SAMPLE_CREDIT_CARDS: {
  id: string;
  name: string;
  issuer: string;
  creditLimit: number;
  statementBalance: number;
  currency: CurrencyCode;
  statementDay: number;
  dueDay: number;
  note: string;
  artId?: string;
  last4?: string;
}[] = [
  {
    id: 'cc_bpi_rewards',
    name: 'BPI Amore Cashback',
    issuer: 'BPI',
    creditLimit: 120000,
    statementBalance: 16450,
    currency: 'PHP',
    statementDay: 12,
    dueDay: 2,
    note: 'Groceries & utilities cashback card',
    artId: 'bpi-amore-cashback',
    last4: '4821',
  },
  {
    id: 'cc_ub_rewards',
    name: 'UnionBank Rewards Platinum',
    issuer: 'UnionBank',
    creditLimit: 95000,
    statementBalance: 8200,
    currency: 'PHP',
    statementDay: 18,
    dueDay: 8,
    note: '3× dining & shopping points',
    artId: 'ub-rewards-visa',
    last4: '9042',
  },
  {
    id: 'cc_maya_black',
    name: 'Maya Black',
    issuer: 'Maya',
    creditLimit: 60000,
    statementBalance: 0,
    currency: 'PHP',
    statementDay: 25,
    dueDay: 15,
    note: 'Zero foreign fee travel & online card',
    artId: 'maya-black',
    last4: '3317',
  },
];

export const SAMPLE_LOANS: {
  id: string;
  name: string;
  provider: string;
  remainingBalance: number;
  monthlyInstallment: number;
  remainingMonths: number;
  monthlyFeePercent: number;
  dueDay: number;
  currency: CurrencyCode;
  note: string;
}[] = [
  {
    id: 'loan_spaylater',
    name: 'SPayLater (Desk Setup)',
    provider: 'Shopee',
    remainingBalance: 9600,
    monthlyInstallment: 2400,
    remainingMonths: 4,
    monthlyFeePercent: 2.95,
    dueDay: 15,
    currency: 'PHP',
    note: 'Ergonomic chair & monitor arm',
  },
];

export const SAMPLE_INSURANCE: {
  id: string;
  name: string;
  provider: string;
  policyType: InsurancePolicyType;
  coverageAmount: number;
  premiumAmount: number;
  cycle: BillingCycle;
  renewalDate: string;
  currency: CurrencyCode;
  note: string;
}[] = [
  {
    id: 'ins_hmo',
    name: 'Comprehensive Health & Term',
    provider: 'AIA / Maxicare',
    policyType: 'health',
    coverageAmount: 2000000,
    premiumAmount: 2450,
    cycle: 'monthly',
    renewalDate: `${new Date().getFullYear() + 1}-03-15`,
    currency: 'PHP',
    note: 'Critical illness + hospitalization coverage',
  },
];

export const SAMPLE_FOREX: {
  id: string;
  foreignCurrency: CurrencyCode;
  quoteCurrency: CurrencyCode;
  amount: number;
  entryRate: number;
  location: string;
  note: string;
}[] = [
  {
    id: 'fx_jpy',
    foreignCurrency: 'JPY',
    quoteCurrency: 'PHP',
    amount: 85000,
    entryRate: 0.372,
    location: 'Travel Cash Envelope',
    note: 'Yen bought ahead of Japan trip',
  },
  {
    id: 'fx_usd',
    foreignCurrency: 'USD',
    quoteCurrency: 'PHP',
    amount: 650,
    entryRate: 56.8,
    location: 'USD Savings Account',
    note: 'Freelance USD reserve',
  },
];

export function buildHistoricalSnapshots() {
  const current = getCurrentMonthKey();
  const offsets = [
    {delta: -5, totalAssets: 892000, totalLiabilities: 34000},
    {delta: -4, totalAssets: 928000, totalLiabilities: 31500},
    {delta: -3, totalAssets: 964000, totalLiabilities: 29000},
    {delta: -2, totalAssets: 1005000, totalLiabilities: 26800},
    {delta: -1, totalAssets: 1048000, totalLiabilities: 25200},
  ];
  return offsets.map((row) => {
    const monthKey = shiftMonthKey(current, row.delta);
    return {
      monthKey,
      totalAssets: row.totalAssets,
      totalLiabilities: row.totalLiabilities,
      netWorth: row.totalAssets - row.totalLiabilities,
    };
  });
}

// ---------------------------------------------------------------------------
// Tightened Starter Categories & Onboarding Presets (1-2 word pill labels)
// ---------------------------------------------------------------------------

export const STARTER_CATEGORY_GROUPS: SeedCategoryGroup[] = [
  {id: 'grp_food', name: 'Food', groupType: 'expense', color: 'coral', icon: 'utensils', sortOrder: 1},
  {id: 'grp_transport', name: 'Transport', groupType: 'expense', color: 'sky', icon: 'bus', sortOrder: 2},
  {id: 'grp_bills', name: 'Bills & Home', groupType: 'expense', color: 'indigo', icon: 'home', sortOrder: 3},
  {id: 'grp_shopping', name: 'Shopping', groupType: 'expense', color: 'magenta', icon: 'shopping-bag', sortOrder: 4},
  {id: 'grp_digital', name: 'Digital', groupType: 'expense', color: 'violet', icon: 'sparkles', sortOrder: 5},
  {id: 'grp_health', name: 'Health', groupType: 'expense', color: 'emerald', icon: 'heart', sortOrder: 6},
  {id: 'grp_fun', name: 'Fun', groupType: 'expense', color: 'amber', icon: 'ticket', sortOrder: 7},
  {id: 'grp_growth', name: 'Growth', groupType: 'expense', color: 'cyan', icon: 'graduation-cap', sortOrder: 8},
  {id: 'grp_care', name: 'Gifts & Care', groupType: 'expense', color: 'rose', icon: 'gift', sortOrder: 9},
  {id: 'grp_finance', name: 'Finance', groupType: 'expense', color: 'slate', icon: 'landmark', sortOrder: 10},
  {id: 'grp_other', name: 'Other', groupType: 'expense', color: 'olive', icon: 'layers', sortOrder: 11},
  {id: 'grp_income', name: 'Income', groupType: 'income', color: 'sage', icon: 'briefcase', sortOrder: 12},
];

export const STARTER_CATEGORIES: SeedCategory[] = [
  // Food
  {id: 'sub_food_groceries', name: 'Groceries', monthlyLimit: 0, color: 'coral', icon: 'shopping-cart', groupId: 'grp_food', categoryType: 'expense'},
  {id: 'sub_food_dining', name: 'Dining', monthlyLimit: 0, color: 'coral', icon: 'utensils', groupId: 'grp_food', categoryType: 'expense'},
  {id: 'sub_food_delivery', name: 'Delivery', monthlyLimit: 0, color: 'coral', icon: 'pizza', groupId: 'grp_food', categoryType: 'expense'},
  {id: 'sub_food_coffee', name: 'Coffee', monthlyLimit: 0, color: 'amber', icon: 'coffee', groupId: 'grp_food', categoryType: 'expense'},
  {id: 'sub_food_snacks', name: 'Snacks', monthlyLimit: 0, color: 'ochre', icon: 'coffee', groupId: 'grp_food', categoryType: 'expense'},
  // Transport
  {id: 'sub_trans_commute', name: 'Commute', monthlyLimit: 0, color: 'sky', icon: 'bus', groupId: 'grp_transport', categoryType: 'expense'},
  {id: 'sub_trans_rides', name: 'Rides', monthlyLimit: 0, color: 'sky', icon: 'car', groupId: 'grp_transport', categoryType: 'expense'},
  {id: 'sub_trans_fuel', name: 'Fuel', monthlyLimit: 0, color: 'cobalt', icon: 'fuel', groupId: 'grp_transport', categoryType: 'expense'},
  {id: 'sub_trans_tolls', name: 'Tolls & Park', monthlyLimit: 0, color: 'cobalt', icon: 'car', groupId: 'grp_transport', categoryType: 'expense'},
  {id: 'sub_trans_care', name: 'Car Care', monthlyLimit: 0, color: 'slate', icon: 'wrench', groupId: 'grp_transport', categoryType: 'expense'},
  // Bills & Home
  {id: 'sub_bills_rent', name: 'Rent', monthlyLimit: 0, color: 'indigo', icon: 'home', groupId: 'grp_bills', categoryType: 'expense'},
  {id: 'sub_bills_electric', name: 'Electric', monthlyLimit: 0, color: 'amber', icon: 'zap', groupId: 'grp_bills', categoryType: 'expense'},
  {id: 'sub_bills_water', name: 'Water', monthlyLimit: 0, color: 'cyan', icon: 'building-2', groupId: 'grp_bills', categoryType: 'expense'},
  {id: 'sub_bills_internet', name: 'Internet', monthlyLimit: 0, color: 'indigo', icon: 'wifi', groupId: 'grp_bills', categoryType: 'expense'},
  {id: 'sub_bills_mobile', name: 'Mobile', monthlyLimit: 0, color: 'indigo', icon: 'smartphone', groupId: 'grp_bills', categoryType: 'expense'},
  {id: 'sub_bills_upkeep', name: 'Upkeep', monthlyLimit: 0, color: 'slate', icon: 'wrench', groupId: 'grp_bills', categoryType: 'expense'},
  // Shopping
  {id: 'sub_shop_online', name: 'Online', monthlyLimit: 0, color: 'magenta', icon: 'shopping-bag', groupId: 'grp_shopping', categoryType: 'expense'},
  {id: 'sub_shop_clothes', name: 'Clothes', monthlyLimit: 0, color: 'magenta', icon: 'shirt', groupId: 'grp_shopping', categoryType: 'expense'},
  {id: 'sub_shop_tech', name: 'Tech', monthlyLimit: 0, color: 'violet', icon: 'smartphone', groupId: 'grp_shopping', categoryType: 'expense'},
  {id: 'sub_shop_home', name: 'Home Goods', monthlyLimit: 0, color: 'plum', icon: 'home', groupId: 'grp_shopping', categoryType: 'expense'},
  // Digital
  {id: 'sub_dig_streaming', name: 'Streaming', monthlyLimit: 0, color: 'violet', icon: 'tv', groupId: 'grp_digital', categoryType: 'expense'},
  {id: 'sub_dig_apps', name: 'Apps', monthlyLimit: 0, color: 'violet', icon: 'smartphone', groupId: 'grp_digital', categoryType: 'expense'},
  {id: 'sub_dig_cloud', name: 'Cloud & AI', monthlyLimit: 0, color: 'indigo', icon: 'sparkles', groupId: 'grp_digital', categoryType: 'expense'},
  {id: 'sub_dig_memberships', name: 'Memberships', monthlyLimit: 0, color: 'plum', icon: 'sparkles', groupId: 'grp_digital', categoryType: 'expense'},
  // Health
  {id: 'sub_health_meds', name: 'Meds', monthlyLimit: 0, color: 'emerald', icon: 'pill', groupId: 'grp_health', categoryType: 'expense'},
  {id: 'sub_health_doctor', name: 'Doctor', monthlyLimit: 0, color: 'emerald', icon: 'stethoscope', groupId: 'grp_health', categoryType: 'expense'},
  {id: 'sub_health_fitness', name: 'Fitness', monthlyLimit: 0, color: 'teal', icon: 'dumbbell', groupId: 'grp_health', categoryType: 'expense'},
  {id: 'sub_health_selfcare', name: 'Self-Care', monthlyLimit: 0, color: 'teal', icon: 'scissors', groupId: 'grp_health', categoryType: 'expense'},
  // Fun
  {id: 'sub_fun_events', name: 'Events', monthlyLimit: 0, color: 'amber', icon: 'music', groupId: 'grp_fun', categoryType: 'expense'},
  {id: 'sub_fun_games', name: 'Games', monthlyLimit: 0, color: 'violet', icon: 'gamepad-2', groupId: 'grp_fun', categoryType: 'expense'},
  {id: 'sub_fun_hangouts', name: 'Hangouts', monthlyLimit: 0, color: 'ochre', icon: 'ticket', groupId: 'grp_fun', categoryType: 'expense'},
  {id: 'sub_fun_travel', name: 'Travel', monthlyLimit: 0, color: 'plum', icon: 'plane', groupId: 'grp_fun', categoryType: 'expense'},
  {id: 'sub_fun_hobbies', name: 'Hobbies', monthlyLimit: 0, color: 'coral', icon: 'camera', groupId: 'grp_fun', categoryType: 'expense'},
  // Growth
  {id: 'sub_growth_courses', name: 'Courses', monthlyLimit: 0, color: 'cyan', icon: 'book-open', groupId: 'grp_growth', categoryType: 'expense'},
  {id: 'sub_growth_books', name: 'Books', monthlyLimit: 0, color: 'cyan', icon: 'book-open', groupId: 'grp_growth', categoryType: 'expense'},
  {id: 'sub_growth_tuition', name: 'Tuition', monthlyLimit: 0, color: 'sky', icon: 'graduation-cap', groupId: 'grp_growth', categoryType: 'expense'},
  {id: 'sub_growth_work', name: 'Work Tools', monthlyLimit: 0, color: 'cobalt', icon: 'briefcase', groupId: 'grp_growth', categoryType: 'expense'},
  // Gifts & Care
  {id: 'sub_care_family', name: 'Family', monthlyLimit: 0, color: 'rose', icon: 'baby', groupId: 'grp_care', categoryType: 'expense'},
  {id: 'sub_care_dates', name: 'Dates', monthlyLimit: 0, color: 'rose', icon: 'heart', groupId: 'grp_care', categoryType: 'expense'},
  {id: 'sub_care_gifts', name: 'Gifts', monthlyLimit: 0, color: 'magenta', icon: 'gift', groupId: 'grp_care', categoryType: 'expense'},
  {id: 'sub_care_donations', name: 'Donations', monthlyLimit: 0, color: 'rose', icon: 'gift', groupId: 'grp_care', categoryType: 'expense'},
  // Finance
  {id: 'sub_fin_fees', name: 'Bank Fees', monthlyLimit: 0, color: 'slate', icon: 'landmark', groupId: 'grp_finance', categoryType: 'expense'},
  {id: 'sub_fin_debt', name: 'Debt', monthlyLimit: 0, color: 'slate', icon: 'credit-card', groupId: 'grp_finance', categoryType: 'expense'},
  {id: 'sub_fin_insurance', name: 'Insurance', monthlyLimit: 0, color: 'teal', icon: 'shield', groupId: 'grp_finance', categoryType: 'expense'},
  {id: 'sub_fin_taxes', name: 'Taxes', monthlyLimit: 0, color: 'slate', icon: 'landmark', groupId: 'grp_finance', categoryType: 'expense'},
  // Other
  {id: 'sub_other_pets', name: 'Pets', monthlyLimit: 0, color: 'olive', icon: 'paw-print', groupId: 'grp_other', categoryType: 'expense'},
  {id: 'sub_other_oneoff', name: 'One-Off', monthlyLimit: 0, color: 'olive', icon: 'wallet', groupId: 'grp_other', categoryType: 'expense'},
  {id: 'sub_other_misc', name: 'Misc', monthlyLimit: 0, color: 'slate', icon: 'layers', groupId: 'grp_other', categoryType: 'expense'},
  // Income (Flat)
  {id: 'inc_salary', name: 'Salary', monthlyLimit: 0, color: 'sage', icon: 'briefcase', groupId: 'grp_income', categoryType: 'income'},
  {id: 'inc_hustle', name: 'Side Hustle', monthlyLimit: 0, color: 'teal', icon: 'briefcase', groupId: 'grp_income', categoryType: 'income'},
  {id: 'inc_business', name: 'Business', monthlyLimit: 0, color: 'sky', icon: 'building-2', groupId: 'grp_income', categoryType: 'income'},
  {id: 'inc_interest', name: 'Interest', monthlyLimit: 0, color: 'emerald', icon: 'trending-up', groupId: 'grp_income', categoryType: 'income'},
  {id: 'inc_cashback', name: 'Cashback', monthlyLimit: 0, color: 'olive', icon: 'piggy-bank', groupId: 'grp_income', categoryType: 'income'},
  {id: 'inc_bonus', name: 'Bonus', monthlyLimit: 0, color: 'amber', icon: 'gift', groupId: 'grp_income', categoryType: 'income'},
  {id: 'inc_payback', name: 'Payback', monthlyLimit: 0, color: 'violet', icon: 'wallet', groupId: 'grp_income', categoryType: 'income'},
  {id: 'inc_other', name: 'Other Income', monthlyLimit: 0, color: 'slate', icon: 'sparkles', groupId: 'grp_income', categoryType: 'income'},
];

const PINNED_BY_STYLE: Record<CommuteStyle, string[]> = {
  commute: [
    'sub_trans_commute',
    'sub_trans_rides',
    'sub_food_coffee',
    'sub_food_dining',
    'sub_food_groceries',
    'sub_food_snacks',
    'sub_bills_mobile',
    'sub_shop_online',
    'sub_fun_hangouts',
  ],
  drive: [
    'sub_trans_fuel',
    'sub_trans_tolls',
    'sub_trans_care',
    'sub_food_coffee',
    'sub_food_groceries',
    'sub_food_dining',
    'sub_bills_internet',
    'sub_shop_online',
    'sub_fun_hangouts',
  ],
  both: [
    'sub_trans_commute',
    'sub_trans_rides',
    'sub_trans_fuel',
    'sub_trans_tolls',
    'sub_food_coffee',
    'sub_food_dining',
    'sub_food_groceries',
    'sub_bills_mobile',
    'sub_shop_online',
  ],
  wfh: [
    'sub_food_delivery',
    'sub_food_coffee',
    'sub_food_groceries',
    'sub_bills_electric',
    'sub_bills_internet',
    'sub_dig_cloud',
    'sub_dig_streaming',
    'sub_shop_online',
    'sub_health_fitness',
  ],
};

/**
 * Returns up to 9 starter expense category IDs pinned first in Quick Entry based on lifestyle.
 */
export function getPinnedStarterCategoryIds(style: CommuteStyle): string[] {
  return PINNED_BY_STYLE[style] ?? PINNED_BY_STYLE.commute;
}

/**
 * Orders expense categories so pinned lifestyle IDs appear first while keeping original order for the rest.
 */
export function prioritizeExpenseCategories(
  categories: BudgetCategory[],
  pinnedIds?: string[]
): BudgetCategory[] {
  const expenseOnly = categories.filter((c) => c.categoryType !== 'income');
  if (!pinnedIds || pinnedIds.length === 0) return expenseOnly;
  const rank = new Map<string, number>();
  pinnedIds.forEach((id, idx) => rank.set(id, idx));
  return [...expenseOnly].sort((a, b) => {
    const ra = rank.get(a.id);
    const rb = rank.get(b.id);
    if (ra !== undefined && rb !== undefined) return ra - rb;
    if (ra !== undefined) return -1;
    if (rb !== undefined) return 1;
    return 0;
  });
}

export interface StarterAccountTemplate {
  key: string;
  name: string;
  subtitle: string;
  preset: string;
  accountType: AccountType;
  institution: string;
  color: CategoryColor;
  note: string;
  defaultSelected: boolean;
  defaultLowBalanceThreshold?: number;
}

export const STARTER_ACCOUNT_TEMPLATES: StarterAccountTemplate[] = [
  {
    key: 'cash',
    name: 'Cash Wallet',
    subtitle: 'Bills, coins & daily fares',
    preset: 'cash',
    accountType: 'cash',
    institution: 'Wallet',
    color: 'slate',
    note: 'Physical cash on hand',
    defaultSelected: true,
  },
  {
    key: 'bank',
    name: 'Payroll / Bank',
    subtitle: 'BPI, BDO, UnionBank or local bank',
    preset: 'bpi',
    accountType: 'bank',
    institution: 'Bank Account',
    color: 'rose',
    note: 'Primary salary & bills bank',
    defaultSelected: true,
  },
  {
    key: 'digital_bank',
    name: 'Digital Bank',
    subtitle: 'MariBank, GoTyme or Tonik',
    preset: 'gotyme',
    accountType: 'bank',
    institution: 'GoTyme Bank',
    color: 'teal',
    note: 'High-yield savings & debit',
    defaultSelected: false,
  },
  {
    key: 'ewallet',
    name: 'E-Wallet',
    subtitle: 'GCash, Maya or QR Ph wallet',
    preset: 'gcash',
    accountType: 'ewallet',
    institution: 'GCash',
    color: 'sky',
    note: 'QR Ph & everyday transfers',
    defaultSelected: true,
  },
  {
    key: 'stored_value',
    name: 'Beep / RFID Card',
    subtitle: 'MRT/LRT Beep or Autosweep/Easytrip',
    preset: 'beep',
    accountType: 'stored_value',
    institution: 'Transit / RFID',
    color: 'indigo',
    note: 'Reloadable transit & toll wallet',
    defaultSelected: false,
    defaultLowBalanceThreshold: 100,
  },
];
