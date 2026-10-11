import { subDays, addDays, formatISO } from 'date-fns';
import {
  db,
  type Account,
  type Transaction,
  type Budget,
  type RecurringBill,
  type CryptoHolding,
  type StockHolding,
} from './index';

export interface PresetBrandConfig {
  id: string;
  name: string;
  aliases: string[];
  type: Account['type'];
  currency: Account['currency'];
  gradient: string;
  borderColor: string;
  accentColor: string;
  logoUrl?: string;
  defaultSpendableBalance: number;
  autoCalculateFromHoldings?: boolean;
}

export const PRESET_ACCOUNTS: PresetBrandConfig[] = [
  {
    id: 'gotyme',
    name: 'GoTyme Bank',
    aliases: ['gotyme', 'go tyme', 'gotymebank'],
    type: 'bank',
    currency: 'PHP',
    gradient: 'from-[#002B30] to-[#004D54]',
    borderColor: '#00D09C',
    accentColor: '#00D09C',
    logoUrl: '/logos/gotyme.png',
    defaultSpendableBalance: 24500,
  },
  {
    id: 'maya',
    name: 'Maya',
    aliases: ['maya', 'paymaya', 'maya bank'],
    type: 'wallet',
    currency: 'PHP',
    gradient: 'from-[#0B1015] to-[#15202B]',
    borderColor: '#00FF77',
    accentColor: '#00FF77',
    logoUrl: '/logos/maya.png',
    defaultSpendableBalance: 12850,
  },
  {
    id: 'gcash',
    name: 'GCash',
    aliases: ['gcash', 'g-cash'],
    type: 'wallet',
    currency: 'PHP',
    gradient: 'from-[#003EA8] to-[#005CE6]',
    borderColor: '#38BDF8',
    accentColor: '#38BDF8',
    logoUrl: '/logos/gcash.png',
    defaultSpendableBalance: 6420,
  },
  {
    id: 'seabank',
    name: 'SeaBank',
    aliases: ['seabank', 'sea bank', 'maribank'],
    type: 'bank',
    currency: 'PHP',
    gradient: 'from-[#3D1400] to-[#6E2600]',
    borderColor: '#FF5B00',
    accentColor: '#FF5B00',
    logoUrl: '/logos/seabank.png',
    defaultSpendableBalance: 45000,
  },
  {
    id: 'bpi',
    name: 'BPI',
    aliases: ['bpi', 'bank of the philippine islands'],
    type: 'bank',
    currency: 'PHP',
    gradient: 'from-[#2A0808] to-[#4D0D0D]',
    borderColor: '#DC2626',
    accentColor: '#EF4444',
    logoUrl: '/logos/bpi.png',
    defaultSpendableBalance: 68200,
  },
  {
    id: 'unionbank',
    name: 'UnionBank',
    aliases: ['unionbank', 'ub', 'union bank'],
    type: 'bank',
    currency: 'PHP',
    gradient: 'from-[#1F1610] to-[#3B2516]',
    borderColor: '#F97316',
    accentColor: '#F97316',
    logoUrl: '/logos/unionbank.png',
    defaultSpendableBalance: 19400,
  },
  {
    id: 'cash',
    name: 'Physical Cash',
    aliases: ['cash', 'wallet', 'onhand', 'pocket cash'],
    type: 'cash',
    currency: 'PHP',
    gradient: 'from-[#1E293B] to-[#334155]',
    borderColor: '#64748B',
    accentColor: '#94A3B8',
    defaultSpendableBalance: 3500,
  },
  {
    id: 'crypto',
    name: 'Crypto Portfolio',
    aliases: ['crypto', 'binance', 'bybit', 'cold storage'],
    type: 'crypto',
    currency: 'USDT',
    gradient: 'from-[#261E05] to-[#42340A]',
    borderColor: '#F59E0B',
    accentColor: '#FBBF24',
    defaultSpendableBalance: 2745.5,
    autoCalculateFromHoldings: true,
  },
  {
    id: 'stocks',
    name: 'Stock Equities',
    aliases: ['stocks', 'gotrade', 'pse', 'col', 'equities'],
    type: 'stocks',
    currency: 'PHP',
    gradient: 'from-[#062419] to-[#0D3D2B]',
    borderColor: '#10B981',
    accentColor: '#34D399',
    defaultSpendableBalance: 84650,
    autoCalculateFromHoldings: true,
  },
];

export const DEFAULT_POCKETS: Account[] = [
  {
    id: 'pocket-gotyme-ef',
    name: 'Emergency Fund',
    type: 'bank',
    balance: 50000,
    targetAmount: 100000,
    currency: 'PHP',
    gradient: 'from-[#002B30] to-[#004D54]',
    borderColor: '#00D09C',
    accentColor: '#00D09C',
    isPocket: true,
    parentAccountId: 'gotyme',
  },
  {
    id: 'pocket-gotyme-vacation',
    name: 'Siargao & Japan Stash',
    type: 'bank',
    balance: 18500,
    targetAmount: 45000,
    currency: 'PHP',
    gradient: 'from-[#002B30] to-[#004D54]',
    borderColor: '#00D09C',
    accentColor: '#00D09C',
    isPocket: true,
    parentAccountId: 'gotyme',
  },
  {
    id: 'pocket-maya-tax',
    name: '13th Month & Tax Buffer',
    type: 'wallet',
    balance: 15000,
    targetAmount: 30000,
    currency: 'PHP',
    gradient: 'from-[#0B1015] to-[#15202B]',
    borderColor: '#00FF77',
    accentColor: '#00FF77',
    isPocket: true,
    parentAccountId: 'maya',
  },
];

export const DEFAULT_CRYPTO_HOLDINGS: CryptoHolding[] = [
  {
    id: 'crypto-btc',
    symbol: 'BTC',
    name: 'Bitcoin',
    amount: 0.018,
    costBasisUsd: 1250,
    lastPriceUsd: 88500,
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'crypto-eth',
    symbol: 'ETH',
    name: 'Ethereum',
    amount: 0.25,
    costBasisUsd: 620,
    lastPriceUsd: 2680,
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'crypto-sol',
    symbol: 'SOL',
    name: 'Solana',
    amount: 3.2,
    costBasisUsd: 380,
    lastPriceUsd: 150.78,
    updatedAt: new Date().toISOString(),
  },
];

export const DEFAULT_STOCK_HOLDINGS: StockHolding[] = [
  {
    id: 'stock-bdo',
    symbol: 'BDO',
    name: 'BDO Unibank (PSE)',
    market: 'PSE',
    shares: 200,
    avgCost: 138.5,
    currentPrice: 154.2,
    currency: 'PHP',
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'stock-areit',
    symbol: 'AREIT',
    name: 'AREIT Inc. (PSE)',
    market: 'PSE',
    shares: 650,
    avgCost: 34.0,
    currentPrice: 38.4,
    currency: 'PHP',
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'stock-voo',
    symbol: 'VOO',
    name: 'Vanguard S&P 500 ETF (GoTrade)',
    market: 'US',
    shares: 1.0,
    avgCost: 475.0,
    currentPrice: 500.0,
    currency: 'USD',
    updatedAt: new Date().toISOString(),
  },
];

export const DEFAULT_BUDGETS: Budget[] = [
  { id: 'budget-food', category: 'Food & Dining', limitAmount: 12000, period: 'monthly' },
  { id: 'budget-transport', category: 'Transportation', limitAmount: 4500, period: 'monthly' },
  { id: 'budget-utilities', category: 'Utilities', limitAmount: 6500, period: 'monthly' },
  { id: 'budget-subscriptions', category: 'Subscriptions', limitAmount: 2500, period: 'monthly' },
  { id: 'budget-shopping', category: 'Shopping', limitAmount: 8000, period: 'monthly' },
  { id: 'budget-health', category: 'Health', limitAmount: 3500, period: 'monthly' },
];

export function buildSampleTransactions(now = new Date()): Transaction[] {
  return [
    {
      id: 'tx-1',
      amount: 185,
      currency: 'PHP',
      type: 'expense',
      category: 'Food & Dining',
      sourceAccountId: 'gcash',
      date: formatISO(now),
      note: 'Iced latte & pastry at Yardstick',
      tags: ['coffee'],
    },
    {
      id: 'tx-2',
      amount: 340,
      currency: 'PHP',
      type: 'expense',
      category: 'Transportation',
      sourceAccountId: 'gotyme',
      date: formatISO(now),
      note: 'GrabCar to BGC High Street',
      tags: ['grab'],
    },
    {
      id: 'tx-3',
      amount: 1450,
      currency: 'PHP',
      type: 'expense',
      category: 'Food & Dining',
      sourceAccountId: 'maya',
      date: formatISO(subDays(now, 1)),
      note: 'Dinner at Mendokoro Ramenba',
      tags: ['dinner'],
    },
    {
      id: 'tx-4',
      amount: 5000,
      currency: 'PHP',
      type: 'transfer',
      category: 'Internal Transfer',
      sourceAccountId: 'bpi',
      targetAccountId: 'gotyme',
      date: formatISO(subDays(now, 1)),
      note: 'InstaPay top-up to GoTyme',
    },
    {
      id: 'tx-5',
      amount: 4280,
      currency: 'PHP',
      type: 'expense',
      category: 'Utilities',
      sourceAccountId: 'bpi',
      date: formatISO(subDays(now, 2)),
      note: 'Meralco electric bill',
      tags: ['bills'],
    },
    {
      id: 'tx-6',
      amount: 549,
      currency: 'PHP',
      type: 'expense',
      category: 'Subscriptions',
      sourceAccountId: 'maya',
      date: formatISO(subDays(now, 3)),
      note: 'Netflix Premium monthly',
      tags: ['streaming'],
    },
    {
      id: 'tx-7',
      amount: 42500,
      currency: 'PHP',
      type: 'income',
      category: 'Salary',
      sourceAccountId: 'bpi',
      date: formatISO(subDays(now, 4)),
      note: 'Bi-monthly payroll credit',
      tags: ['payroll'],
    },
    {
      id: 'tx-8',
      amount: 2190,
      currency: 'PHP',
      type: 'expense',
      category: 'Shopping',
      sourceAccountId: 'gotyme',
      date: formatISO(subDays(now, 5)),
      note: 'Uniqlo Airism essentials',
    },
  ];
}

export function buildSampleRecurring(now = new Date()): RecurringBill[] {
  return [
    {
      id: 'rec-converge',
      name: 'PLDT / Converge Fiber 1699',
      amount: 1699,
      accountId: 'gcash',
      category: 'Utilities',
      recurrence: 'monthly',
      nextDueDate: formatISO(addDays(now, 3)),
    },
    {
      id: 'rec-spotify',
      name: 'Spotify Duo + iCloud+',
      amount: 368,
      accountId: 'gotyme',
      category: 'Subscriptions',
      recurrence: 'monthly',
      nextDueDate: formatISO(addDays(now, 6)),
    },
    {
      id: 'rec-condo',
      name: 'Condo Assoc Dues & Water',
      amount: 3450,
      accountId: 'bpi',
      category: 'Utilities',
      recurrence: 'monthly',
      nextDueDate: formatISO(addDays(now, 10)),
    },
    {
      id: 'rec-gym',
      name: 'Anytime Fitness Membership',
      amount: 2500,
      accountId: 'maya',
      category: 'Health',
      recurrence: 'monthly',
      nextDueDate: formatISO(addDays(now, 14)),
    },
  ];
}

export async function ensureSeedData(): Promise<void> {
  const initialized = await db.settings.get('db_initialized');
  if (initialized?.value) return;

  await restoreSampleData();
}

export async function restoreSampleData(): Promise<void> {
  const now = new Date();
  const baseAccounts: Account[] = PRESET_ACCOUNTS.map((preset) => ({
    id: preset.id,
    name: preset.name,
    type: preset.type,
    balance: preset.defaultSpendableBalance,
    currency: preset.currency,
    gradient: preset.gradient,
    borderColor: preset.borderColor,
    accentColor: preset.accentColor,
    logoUrl: preset.logoUrl,
    isPocket: false,
    autoCalculateFromHoldings: preset.autoCalculateFromHoldings,
  }));

  await db.transaction(
    'rw',
    [
      db.accounts,
      db.transactions,
      db.budgets,
      db.recurring,
      db.cryptoHoldings,
      db.stockHoldings,
      db.settings,
    ],
    async () => {
      await db.accounts.clear();
      await db.transactions.clear();
      await db.budgets.clear();
      await db.recurring.clear();
      await db.cryptoHoldings.clear();
      await db.stockHoldings.clear();

      await db.accounts.bulkPut([...baseAccounts, ...DEFAULT_POCKETS]);
      await db.cryptoHoldings.bulkPut(DEFAULT_CRYPTO_HOLDINGS);
      await db.stockHoldings.bulkPut(DEFAULT_STOCK_HOLDINGS);
      await db.budgets.bulkPut(DEFAULT_BUDGETS);
      await db.recurring.bulkPut(buildSampleRecurring(now));
      await db.transactions.bulkPut(buildSampleTransactions(now));

      await db.settings.put({ key: 'db_initialized', value: true });
      await db.settings.put({ key: 'is_demo_data', value: true });
    }
  );
}

export async function resetToZero(): Promise<void> {
  const zeroAccounts: Account[] = PRESET_ACCOUNTS.map((preset) => ({
    id: preset.id,
    name: preset.name,
    type: preset.type,
    balance: 0,
    currency: preset.currency,
    gradient: preset.gradient,
    borderColor: preset.borderColor,
    accentColor: preset.accentColor,
    logoUrl: preset.logoUrl,
    isPocket: false,
    autoCalculateFromHoldings: preset.autoCalculateFromHoldings,
  }));

  await db.transaction(
    'rw',
    [
      db.accounts,
      db.transactions,
      db.budgets,
      db.recurring,
      db.cryptoHoldings,
      db.stockHoldings,
      db.settings,
    ],
    async () => {
      await db.accounts.clear();
      await db.transactions.clear();
      await db.cryptoHoldings.clear();
      await db.stockHoldings.clear();
      await db.recurring.clear();

      await db.accounts.bulkPut(zeroAccounts);
      await db.budgets.bulkPut(DEFAULT_BUDGETS);
      await db.settings.put({ key: 'db_initialized', value: true });
      await db.settings.put({ key: 'is_demo_data', value: false });
    }
  );
}

export async function executeTransaction(
  txInput: Omit<Transaction, 'id'> & { id?: string }
): Promise<Transaction> {
  const tx: Transaction = {
    ...txInput,
    id: txInput.id || `tx-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  };

  await db.transaction('rw', [db.transactions, db.accounts], async () => {
    await db.transactions.put(tx);

    const source = await db.accounts.get(tx.sourceAccountId);
    if (source) {
      if (tx.type === 'expense') {
        await db.accounts.update(source.id, {
          balance: Math.round((source.balance - tx.amount) * 100) / 100,
        });
      } else if (tx.type === 'income') {
        await db.accounts.update(source.id, {
          balance: Math.round((source.balance + tx.amount) * 100) / 100,
        });
      } else if (tx.type === 'transfer') {
        await db.accounts.update(source.id, {
          balance: Math.round((source.balance - tx.amount) * 100) / 100,
        });
        if (tx.targetAccountId) {
          const target = await db.accounts.get(tx.targetAccountId);
          if (target) {
            await db.accounts.update(target.id, {
              balance: Math.round((target.balance + tx.amount) * 100) / 100,
            });
          }
        }
      }
    }
  });

  return tx;
}

export async function deleteTransactionWithReversal(txId: string): Promise<void> {
  await db.transaction('rw', [db.transactions, db.accounts], async () => {
    const tx = await db.transactions.get(txId);
    if (!tx) return;

    const source = await db.accounts.get(tx.sourceAccountId);
    if (source) {
      if (tx.type === 'expense') {
        await db.accounts.update(source.id, {
          balance: Math.round((source.balance + tx.amount) * 100) / 100,
        });
      } else if (tx.type === 'income') {
        await db.accounts.update(source.id, {
          balance: Math.round((source.balance - tx.amount) * 100) / 100,
        });
      } else if (tx.type === 'transfer') {
        await db.accounts.update(source.id, {
          balance: Math.round((source.balance + tx.amount) * 100) / 100,
        });
        if (tx.targetAccountId) {
          const target = await db.accounts.get(tx.targetAccountId);
          if (target) {
            await db.accounts.update(target.id, {
              balance: Math.round((target.balance - tx.amount) * 100) / 100,
            });
          }
        }
      }
    }

    await db.transactions.delete(txId);
  });
}
