import Dexie, { type Table } from 'dexie';

export type CurrencyCode = 'PHP' | 'USD' | 'USDT';

export type RecurrenceCadence =
  | 'weekly'
  | 'biweekly'
  | 'twice_monthly'
  | 'monthly'
  | 'quarterly'
  | 'semiannual'
  | 'yearly';

export interface Account {
  id: string;
  name: string;
  type: 'bank' | 'wallet' | 'cash' | 'crypto' | 'stocks';
  balance: number;
  currency: CurrencyCode;
  gradient: string;
  borderColor?: string;
  accentColor?: string;
  logoUrl?: string;
  isPocket?: boolean;
  parentAccountId?: string;
  targetAmount?: number;
  autoCalculateFromHoldings?: boolean;
  isShared?: boolean;
  sharedWithPartner?: string;
  ownerEmail?: string;
  ownerId?: string;
}

export interface Transaction {
  id: string;
  amount: number;
  currency: CurrencyCode;
  type: 'expense' | 'income' | 'transfer';
  category: string;
  sourceAccountId: string;
  targetAccountId?: string;
  date: string; // ISO 8601
  note?: string;
  tags?: string[];
  createdBy?: string;
  createdByEmail?: string;
}

export interface Budget {
  id: string;
  category: string;
  limitAmount: number;
  period: 'monthly';
}

export interface RecurringBill {
  id: string;
  name: string;
  amount: number;
  accountId: string;
  category: string;
  recurrence: RecurrenceCadence;
  nextDueDate: string;
}

export interface CryptoHolding {
  id: string;
  symbol: string;
  name?: string;
  amount: number;
  costBasisUsd?: number;
  lastPriceUsd: number;
  updatedAt: string;
}

export interface StockHolding {
  id: string;
  symbol: string;
  name: string;
  market: 'PSE' | 'US';
  shares: number;
  avgCost: number;
  currentPrice: number;
  currency: 'PHP' | 'USD';
  updatedAt: string;
}

export interface AppSetting {
  key: string;
  value: any;
}

export type OlaPaymentFrequency =
  | 'monthly'
  | 'bimonthly'
  | 'biweekly'
  | 'weekly'
  | 'onetime';

export interface OlaLoan {
  id: string;
  appName: string; // e.g. "GLoan", "SPayLater", "Billease"
  loanLabel?: string; // e.g. "Cash Loan", "iPhone 16 Installment"
  principalReceived: number; // How much the user actually got
  installmentAmount: number; // How much they pay every schedule
  totalInstallments: number; // Total number of payments
  paidInstallments: number; // Number of payments completed so far
  frequency: OlaPaymentFrequency; // Every when they pay
  nextDueDate: string; // ISO 8601
  paymentAccountId: string; // Default wallet/bank used to pay (e.g. 'gcash')
  accentColor?: string;
  status: 'active' | 'paid';
  createdAt: string;
}

export class StackDatabase extends Dexie {
  accounts!: Table<Account>;
  transactions!: Table<Transaction>;
  budgets!: Table<Budget>;
  recurring!: Table<RecurringBill>;
  cryptoHoldings!: Table<CryptoHolding>;
  stockHoldings!: Table<StockHolding>;
  loans!: Table<OlaLoan>;
  settings!: Table<AppSetting>;

  constructor() {
    super('StackDatabase');
    this.version(1).stores({
      accounts: 'id, name, type, parentAccountId',
      transactions: 'id, type, category, sourceAccountId, targetAccountId, date',
      budgets: 'id, category',
      recurring: 'id, nextDueDate',
      cryptoHoldings: 'id, symbol',
      stockHoldings: 'id, symbol, market',
      settings: 'key',
    });
    this.version(2).stores({
      accounts: 'id, name, type, parentAccountId',
      transactions: 'id, type, category, sourceAccountId, targetAccountId, date',
      budgets: 'id, category',
      recurring: 'id, nextDueDate',
      cryptoHoldings: 'id, symbol',
      stockHoldings: 'id, symbol, market',
      loans: 'id, appName, status, nextDueDate',
      settings: 'key',
    });
    this.version(3).stores({
      accounts: 'id, name, type, parentAccountId, isShared',
      transactions: 'id, type, category, sourceAccountId, targetAccountId, date',
      budgets: 'id, category',
      recurring: 'id, nextDueDate',
      cryptoHoldings: 'id, symbol',
      stockHoldings: 'id, symbol, market',
      loans: 'id, appName, status, nextDueDate',
      settings: 'key',
    });
  }
}

export const db = new StackDatabase();
