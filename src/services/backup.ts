import { db } from '../db';
import {
  formatTransactionsCsv,
  parseBackupJson,
  serializeBackupJson,
} from '../domain/backupCodec';

export type { StackBackupSnapshot } from '../domain/backupCodec';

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

export async function exportTransactionsToCsv(): Promise<void> {
  const [transactions, accounts] = await Promise.all([
    db.transactions.orderBy('date').reverse().toArray(),
    db.accounts.toArray(),
  ]);

  const { csv, filename } = formatTransactionsCsv(transactions, accounts);
  triggerFileDownload(csv, filename, 'text/csv;charset=utf-8;');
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
    goals,
    creditCards,
    insurancePolicies,
    forexPositions,
  ] = await Promise.all([
    db.accounts.toArray(),
    db.transactions.toArray(),
    db.budgets.toArray(),
    db.recurring.toArray(),
    db.cryptoHoldings.toArray(),
    db.stockHoldings.toArray(),
    db.loans.toArray(),
    db.goals.toArray(),
    db.creditCards.toArray(),
    db.insurancePolicies.toArray(),
    db.forexPositions.toArray(),
  ]);

  const { json, filename } = serializeBackupJson({
    accounts,
    transactions,
    budgets,
    recurring,
    cryptoHoldings,
    stockHoldings,
    loans,
    goals,
    creditCards,
    insurancePolicies,
    forexPositions,
  });

  triggerFileDownload(json, filename, 'application/json');
}

/**
 * Restores a JSON Backup Snapshot into IndexedDB, clears `is_demo_data`,
 * and leaves the `syncOutbox` seam active so all restored items queue for cloud sync.
 */
export async function importFullBackupJson(
  jsonString: string,
  mode: 'replace' | 'merge' = 'merge'
): Promise<{ accountsCount: number; transactionsCount: number }> {
  const userIdSetting = await db.settings.get('user_id');
  const currentUserId =
    typeof userIdSetting?.value === 'string' && userIdSetting.value
      ? userIdSetting.value
      : undefined;

  const payload = parseBackupJson(jsonString, currentUserId);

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
      db.goals,
      db.creditCards,
      db.insurancePolicies,
      db.forexPositions,
      db.settings,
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
          db.goals.clear(),
          db.creditCards.clear(),
          db.insurancePolicies.clear(),
          db.forexPositions.clear(),
        ]);
      }

      if (payload.accounts.length) await db.accounts.bulkPut(payload.accounts);
      if (payload.transactions.length)
        await db.transactions.bulkPut(payload.transactions);
      if (payload.budgets.length) await db.budgets.bulkPut(payload.budgets);
      if (payload.recurring.length) await db.recurring.bulkPut(payload.recurring);
      if (payload.cryptoHoldings.length)
        await db.cryptoHoldings.bulkPut(payload.cryptoHoldings);
      if (payload.stockHoldings.length)
        await db.stockHoldings.bulkPut(payload.stockHoldings);
      if (payload.loans.length) await db.loans.bulkPut(payload.loans);
      if (payload.goals?.length) await db.goals.bulkPut(payload.goals);
      if (payload.creditCards?.length)
        await db.creditCards.bulkPut(payload.creditCards);
      if (payload.insurancePolicies?.length)
        await db.insurancePolicies.bulkPut(payload.insurancePolicies);
      if (payload.forexPositions?.length)
        await db.forexPositions.bulkPut(payload.forexPositions);

      await Promise.all([
        db.settings.put({ key: 'db_initialized', value: true }),
        db.settings.put({ key: 'is_demo_data', value: false }),
      ]);
    }
  );

  return {
    accountsCount: payload.accounts.length,
    transactionsCount: payload.transactions.length,
  };
}
