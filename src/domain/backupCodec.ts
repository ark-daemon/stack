import type {
  Account,
  Budget,
  CreditCard,
  CryptoHolding,
  ForexPosition,
  Goal,
  InsurancePolicy,
  OlaLoan,
  RecurringBill,
  StockHolding,
  Transaction,
} from '../db';
import { withNormalizedOwnerId } from './ownership';

export interface StackBackupSnapshot {
  version: number;
  exportedAt: string;
  accounts: Account[];
  transactions: Transaction[];
  budgets: Budget[];
  recurring: RecurringBill[];
  cryptoHoldings: CryptoHolding[];
  stockHoldings: StockHolding[];
  loans?: OlaLoan[];
  goals?: Goal[];
  creditCards?: CreditCard[];
  insurancePolicies?: InsurancePolicy[];
  forexPositions?: ForexPosition[];
}

export interface BackupDataPayload {
  accounts: Account[];
  transactions: Transaction[];
  budgets: Budget[];
  recurring: RecurringBill[];
  cryptoHoldings: CryptoHolding[];
  stockHoldings: StockHolding[];
  loans: OlaLoan[];
  goals?: Goal[];
  creditCards?: CreditCard[];
  insurancePolicies?: InsurancePolicy[];
  forexPositions?: ForexPosition[];
}

/**
 * Serializes local data tables into a versioned JSON Backup Snapshot with date-stamped filename.
 */
export function serializeBackupJson(
  payload: BackupDataPayload,
  now = new Date()
): { json: string; filename: string } {
  const snapshot: StackBackupSnapshot = {
    version: 3,
    exportedAt: now.toISOString(),
    accounts: payload.accounts,
    transactions: payload.transactions,
    budgets: payload.budgets,
    recurring: payload.recurring,
    cryptoHoldings: payload.cryptoHoldings,
    stockHoldings: payload.stockHoldings,
    loans: payload.loans,
    goals: payload.goals ?? [],
    creditCards: payload.creditCards ?? [],
    insurancePolicies: payload.insurancePolicies ?? [],
    forexPositions: payload.forexPositions ?? [],
  };

  const datePart = now.toISOString().slice(0, 10);
  return {
    json: JSON.stringify(snapshot, null, 2),
    filename: `stakd_backup_${datePart}.json`,
  };
}

/**
 * Validates and normalizes an imported JSON Backup Snapshot.
 * Backfills missing `ownerId` from legacy `uid::id` keys while optionally associating bare rows
 * to the currently signed-in local user ID.
 */
export function parseBackupJson(
  jsonString: string,
  currentUserId?: string
): BackupDataPayload {
  const parsed = JSON.parse(jsonString) as Partial<StackBackupSnapshot>;
  if (!Array.isArray(parsed.accounts) || !Array.isArray(parsed.transactions)) {
    throw new Error(
      'Invalid backup file format. Missing accounts or transactions array.'
    );
  }

  return {
    accounts: parsed.accounts.map((acc) =>
      withNormalizedOwnerId(acc, currentUserId)
    ),
    transactions: parsed.transactions.map((tx) =>
      withNormalizedOwnerId(tx, currentUserId)
    ),
    budgets: Array.isArray(parsed.budgets) ? parsed.budgets : [],
    recurring: Array.isArray(parsed.recurring) ? parsed.recurring : [],
    cryptoHoldings: Array.isArray(parsed.cryptoHoldings)
      ? parsed.cryptoHoldings
      : [],
    stockHoldings: Array.isArray(parsed.stockHoldings)
      ? parsed.stockHoldings
      : [],
    loans: Array.isArray(parsed.loans) ? parsed.loans : [],
    goals: Array.isArray(parsed.goals) ? parsed.goals : [],
    creditCards: Array.isArray(parsed.creditCards) ? parsed.creditCards : [],
    insurancePolicies: Array.isArray(parsed.insurancePolicies)
      ? parsed.insurancePolicies
      : [],
    forexPositions: Array.isArray(parsed.forexPositions)
      ? parsed.forexPositions
      : [],
  };
}

/**
 * Formats transactions into RFC-4180 escaped CSV text for spreadsheet export.
 */
export function formatTransactionsCsv(
  transactions: Transaction[],
  accounts: Account[]
): { csv: string; filename: string } {
  const accountMap = new Map(accounts.map((a) => [a.id, a.name]));

  const headers = [
    'ID',
    'Date',
    'Type',
    'Category',
    'Amount',
    'Currency',
    'Source Account',
    'Target Account',
    'Note',
  ];

  const escapeCsv = (val: string | number | undefined) => {
    if (val === undefined || val === null) return '';
    const str = String(val);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rows = transactions.map((tx) => [
    tx.id,
    tx.date,
    tx.type,
    tx.category,
    tx.amount.toFixed(2),
    tx.currency,
    accountMap.get(tx.sourceAccountId) || tx.sourceAccountId,
    tx.targetAccountId
      ? accountMap.get(tx.targetAccountId) || tx.targetAccountId
      : '',
    tx.note || '',
  ]);

  return {
    csv: [
      headers.join(','),
      ...rows.map((r) => r.map(escapeCsv).join(',')),
    ].join('\n'),
    filename: 'stakd_transactions_export.csv',
  };
}
