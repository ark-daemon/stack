import { createClient } from '@supabase/supabase-js';
import {
  db,
  type Account,
  type Transaction,
  type Budget,
  type RecurringBill,
  type CryptoHolding,
  type StockHolding,
  type OlaLoan,
} from '../db';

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
}

export async function exportTransactionsToCsv(): Promise<void> {
  const [transactions, accounts] = await Promise.all([
    db.transactions.orderBy('date').reverse().toArray(),
    db.accounts.toArray(),
  ]);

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

  const csvContent = [
    headers.join(','),
    ...rows.map((r) => r.map(escapeCsv).join(',')),
  ].join('\n');

  triggerFileDownload(
    csvContent,
    'stack_transactions_export.csv',
    'text/csv;charset=utf-8;'
  );
}

export async function exportFullBackupJson(): Promise<void> {
  const [
    accounts,
    transactions,
    budgets,
    recurring,
    cryptoHoldings,
    stockHoldings,
    loans,
  ] = await Promise.all([
    db.accounts.toArray(),
    db.transactions.toArray(),
    db.budgets.toArray(),
    db.recurring.toArray(),
    db.cryptoHoldings.toArray(),
    db.stockHoldings.toArray(),
    db.loans.toArray(),
  ]);

  const snapshot: StackBackupSnapshot = {
    version: 2,
    exportedAt: new Date().toISOString(),
    accounts,
    transactions,
    budgets,
    recurring,
    cryptoHoldings,
    stockHoldings,
    loans,
  };

  const datePart = new Date().toISOString().slice(0, 10);
  triggerFileDownload(
    JSON.stringify(snapshot, null, 2),
    `stack_backup_${datePart}.json`,
    'application/json'
  );
}

export async function importFullBackupJson(
  jsonString: string,
  mode: 'replace' | 'merge' = 'merge'
): Promise<{ accountsCount: number; transactionsCount: number }> {
  const parsed = JSON.parse(jsonString) as Partial<StackBackupSnapshot>;
  if (!parsed || !Array.isArray(parsed.accounts) || !Array.isArray(parsed.transactions)) {
    throw new Error('Invalid backup file format. Missing accounts or transactions array.');
  }

  await db.transaction(
    'rw',
    [
      db.accounts,
      db.transactions,
      db.budgets,
      db.recurring,
      db.cryptoHoldings,
      db.stockHoldings,
      db.loans,
    ],
    async () => {
      if (mode === 'replace') {
        await Promise.all([
          db.accounts.clear(),
          db.transactions.clear(),
          db.budgets.clear(),
          db.recurring.clear(),
          db.cryptoHoldings.clear(),
          db.stockHoldings.clear(),
          db.loans.clear(),
        ]);
      }

      if (parsed.accounts?.length) await db.accounts.bulkPut(parsed.accounts);
      if (parsed.transactions?.length)
        await db.transactions.bulkPut(parsed.transactions);
      if (parsed.budgets?.length) await db.budgets.bulkPut(parsed.budgets);
      if (parsed.recurring?.length) await db.recurring.bulkPut(parsed.recurring);
      if (parsed.cryptoHoldings?.length)
        await db.cryptoHoldings.bulkPut(parsed.cryptoHoldings);
      if (parsed.stockHoldings?.length)
        await db.stockHoldings.bulkPut(parsed.stockHoldings);
      if (parsed.loans?.length) await db.loans.bulkPut(parsed.loans);
    }
  );

  return {
    accountsCount: parsed.accounts.length,
    transactionsCount: parsed.transactions.length,
  };
}

export async function syncWithSupabase(
  supabaseUrl: string,
  supabaseAnonKey: string
): Promise<{ status: 'success' | 'error'; message: string; syncedAt?: string }> {
  if (!supabaseUrl.trim() || !supabaseAnonKey.trim()) {
    return {
      status: 'error',
      message: 'Please enter both your Supabase Project URL and Anon Key.',
    };
  }

  try {
    const supabase = createClient(supabaseUrl.trim(), supabaseAnonKey.trim());

    const [
      localAccounts,
      localTransactions,
      localBudgets,
      localRecurring,
      localCrypto,
    ] = await Promise.all([
      db.accounts.toArray(),
      db.transactions.toArray(),
      db.budgets.toArray(),
      db.recurring.toArray(),
      db.cryptoHoldings.toArray(),
    ]);

    // Push local rows to Supabase tables using upsert
    const { error: accErr } = await supabase
      .from('accounts')
      .upsert(localAccounts, { onConflict: 'id' });
    if (accErr) throw new Error(`Accounts sync: ${accErr.message}`);

    const { error: txErr } = await supabase
      .from('transactions')
      .upsert(localTransactions, { onConflict: 'id' });
    if (txErr) throw new Error(`Transactions sync: ${txErr.message}`);

    await supabase.from('budgets').upsert(localBudgets, { onConflict: 'id' });
    await supabase.from('recurring').upsert(localRecurring, { onConflict: 'id' });
    await supabase
      .from('crypto_holdings')
      .upsert(localCrypto, { onConflict: 'id' });

    // Pull remote rows back into local IndexedDB
    const { data: remoteAccounts } = await supabase.from('accounts').select('*');
    const { data: remoteTransactions } = await supabase
      .from('transactions')
      .select('*');

    if (remoteAccounts?.length) {
      await db.accounts.bulkPut(remoteAccounts as Account[]);
    }
    if (remoteTransactions?.length) {
      await db.transactions.bulkPut(remoteTransactions as Transaction[]);
    }

    const syncedAt = new Date().toISOString();
    await db.settings.put({ key: 'last_supabase_sync', value: syncedAt });

    return {
      status: 'success',
      message: `Synced ${localAccounts.length} accounts & ${localTransactions.length} transactions with Supabase.`,
      syncedAt,
    };
  } catch (err: any) {
    return {
      status: 'error',
      message:
        err?.message ||
        'Could not reach Supabase. Ensure tables (accounts, transactions, budgets, recurring, crypto_holdings) exist.',
    };
  }
}

function triggerFileDownload(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
