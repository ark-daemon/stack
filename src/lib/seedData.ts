import {
  type AccountType,
  type AssetClass,
  type BillingCycle,
  type CategoryColor,
  type CategoryIconKey,
  type CurrencyCode,
  type GoalStatus,
  type InsurancePolicyType,
  type RecurringCadence,
  type TransactionType,
} from '../types/finance';
import {getCurrentMonthKey, shiftMonthKey} from './format';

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
    name: 'SeaBank',
    preset: 'seabank',
    accountType: 'bank',
    currency: 'PHP',
    balance: 92400,
    institution: 'SeaBank PH',
    color: 'amber',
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
    assetClass: 'stocks',
    name: 'Vanguard S&P 500 ETF',
    symbol: 'VOO',
    quantity: 8.5,
    unitPrice: 32050,
    costBasis: 235000,
    apr: 0,
    institution: 'IBKR / GoTrade',
    note: 'Core US index allocation (PHP value)',
  },
  {
    id: 'hld_psei',
    assetClass: 'stocks',
    name: 'AREIT Inc.',
    symbol: 'AREIT',
    quantity: 2400,
    unitPrice: 39.2,
    costBasis: 84000,
    apr: 0,
    institution: 'DragonFi (PSE)',
    note: 'Philippine dividend REIT',
  },
  {
    id: 'hld_btc',
    assetClass: 'crypto',
    name: 'Bitcoin',
    symbol: 'BTC',
    quantity: 0.045,
    unitPrice: 5320000,
    costBasis: 168000,
    apr: 0,
    institution: 'Cold Wallet',
    note: 'Long-term BTC stack',
  },
  {
    id: 'hld_mp2',
    assetClass: 'cash',
    name: 'Pag-IBIG MP2 Savings',
    symbol: 'MP2',
    quantity: 1,
    unitPrice: 145000,
    costBasis: 145000,
    apr: 7.05,
    institution: 'Pag-IBIG Fund',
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
