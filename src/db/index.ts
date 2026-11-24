import Dexie, { type Table } from 'dexie';
import { parseLegacyOwnerId } from '../domain/ownership';
import { normalizeLocalSyncTableName } from '../domain/syncCore';
import {
  createSyncOutboxMiddleware,
  runWithoutSyncOutbox,
  type SyncOutboxEntry,
} from '../services/syncOutbox';

export type { SyncOutboxEntry } from '../services/syncOutbox';

export type CurrencyCode = string;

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
  targetAmount?: number;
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
  ownerId?: string;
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
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Dexie key/value store holds typed primitives and snapshots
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

export type GoalFundingMode = 'budget' | 'accounts';
export type GoalStatus = 'active' | 'completed' | 'archived';

export interface Goal {
  id: string;
  name: string;
  icon: string;
  templateId?: string;
  scope: 'mine' | 'ours';
  targetAmount: number;
  currentAmount: number;
  currency: CurrencyCode;
  targetDate?: string;
  fundingMode: GoalFundingMode;
  linkedAccountIds?: string[];
  status: GoalStatus;
  createdAt: string;
  completedAt?: string;
  ownerId?: string;
}

export interface CreditCard {
  id: string;
  name: string; // e.g. "BPI Amore Visa"
  issuer?: string;
  creditLimit: number;
  statementBalance: number; // Amount currently owed
  currency: CurrencyCode;
  statementDay: number; // 1-31
  dueDay: number; // 1-31
  createdAt: string;
}

export type InsuranceKind = 'life' | 'health' | 'auto' | 'property' | 'travel' | 'other';
export type PremiumCycle = 'monthly' | 'quarterly' | 'semiannual' | 'yearly';

export interface InsurancePolicy {
  id: string;
  name: string; // e.g. "Term Life 20"
  provider: string; // e.g. "Sun Life"
  kind: InsuranceKind;
  coverageAmount: number;
  premiumAmount: number;
  premiumCycle: PremiumCycle;
  currency: CurrencyCode;
  nextDueDate: string; // ISO 8601
  createdAt: string;
}

export interface ForexPosition {
  id: string;
  currency: CurrencyCode; // Held currency, e.g. "USD"
  amount: number; // Units held
  entryRate: number; // Units of base currency paid per 1 unit
  baseCurrency: CurrencyCode; // Usually "PHP"
  label?: string; // Where it is held, e.g. "BDO Dollar Savings"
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
  goals!: Table<Goal>;
  creditCards!: Table<CreditCard>;
  insurancePolicies!: Table<InsurancePolicy>;
  forexPositions!: Table<ForexPosition>;
  settings!: Table<AppSetting>;
  syncOutbox!: Table<SyncOutboxEntry, number>;

  constructor() {
    super('StackDatabase');
    this.use(createSyncOutboxMiddleware());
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
    this.version(4)
      .stores({
        accounts: 'id, name, type, parentAccountId, isShared, ownerId',
        transactions: 'id, type, category, sourceAccountId, targetAccountId, date, ownerId',
        budgets: 'id, category',
        recurring: 'id, nextDueDate',
        cryptoHoldings: 'id, symbol',
        stockHoldings: 'id, symbol, market',
        loans: 'id, appName, status, nextDueDate',
        settings: 'key',
        syncOutbox: '++seq, tableRowKey',
      })
      .upgrade(async (tx) => {
        const settingsTable = tx.table('settings');
        const legacyDeletes = await settingsTable.get('pending_remote_deletes_v1');
        if (Array.isArray(legacyDeletes?.value) && legacyDeletes.value.length > 0) {
          const outboxTable = tx.table('syncOutbox');
          const seen = new Set<string>();
          const nowIso = new Date().toISOString();
          for (const item of legacyDeletes.value) {
            if (
              !item ||
              typeof item.id !== 'string' ||
              typeof item.table !== 'string'
            ) {
              continue;
            }
            const localTable = normalizeLocalSyncTableName(item.table);
            if (!localTable) continue;
            const tableRowKey = `${localTable}:${item.id}`;
            if (seen.has(tableRowKey)) continue;
            seen.add(tableRowKey);
            await outboxTable.add({
              tableRowKey,
              table: localTable,
              rowId: item.id,
              op: 'delete',
              ownerId: parseLegacyOwnerId(item.id),
              updatedAt: nowIso,
            });
          }
          await settingsTable.delete('pending_remote_deletes_v1');
        }

        await tx
          .table('accounts')
          .toCollection()
          .modify((acc: Account) => {
            if (!acc.ownerId) {
              const legacyOwner = parseLegacyOwnerId(acc.id);
              if (legacyOwner) acc.ownerId = legacyOwner;
            }
          });

        await tx
          .table('transactions')
          .toCollection()
          .modify((item: Transaction) => {
            if (!item.ownerId) {
              const legacyOwner = parseLegacyOwnerId(item.id);
              if (legacyOwner) item.ownerId = legacyOwner;
            }
          });
      });

    this.version(5).stores({
      accounts: 'id, name, type, parentAccountId, isShared, ownerId',
      transactions: 'id, type, category, sourceAccountId, targetAccountId, date, ownerId',
      budgets: 'id, category',
      recurring: 'id, nextDueDate',
      cryptoHoldings: 'id, symbol',
      stockHoldings: 'id, symbol, market',
      loans: 'id, appName, status, nextDueDate',
      goals: 'id, status, scope, createdAt, ownerId',
      settings: 'key',
      syncOutbox: '++seq, tableRowKey',
    });

    // v6: optional modules (Credit Cards, Insurance, Forex). Local-only tables.
    this.version(6).stores({
      accounts: 'id, name, type, parentAccountId, isShared, ownerId',
      transactions: 'id, type, category, sourceAccountId, targetAccountId, date, ownerId',
      budgets: 'id, category',
      recurring: 'id, nextDueDate',
      cryptoHoldings: 'id, symbol',
      stockHoldings: 'id, symbol, market',
      loans: 'id, appName, status, nextDueDate',
      goals: 'id, status, scope, createdAt, ownerId',
      creditCards: 'id, name, dueDay',
      insurancePolicies: 'id, kind, nextDueDate',
      forexPositions: 'id, currency',
      settings: 'key',
      syncOutbox: '++seq, tableRowKey',
    });
  }
}

export const db = new StackDatabase();

/**
 * Executes a local write batch without queuing Sync Outbox entries or triggering
 * background sync (used for remote pulls and demo/seed resets).
 */
export async function withoutSyncOutbox<T>(
  tables: readonly Table[],
  work: () => Promise<T> | T
): Promise<T> {
  return runWithoutSyncOutbox(db, tables, work);
}
