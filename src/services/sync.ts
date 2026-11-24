import type { Table } from 'dexie';
import {
  db,
  withoutSyncOutbox,
  type Account,
  type Budget,
  type CryptoHolding,
  type OlaLoan,
  type RecurringBill,
  type StockHolding,
  type Transaction,
} from '../db';
import { resetToZero } from '../db/seed';
import { deriveDisplayName } from '../domain/authUrl';
import { isPartnerOwned, toRemoteId } from '../domain/ownership';
import {
  buildPartnerSharedBalancePatches,
  findStalePartnerIds,
  mapPulledCloudSnapshot,
  reconcileOwnAccountBalances,
  sanitizeAccountForPush,
  sanitizeBudgetForPush,
  sanitizeCryptoForPush,
  sanitizeLoanForPush,
  sanitizeRecurringForPush,
  sanitizeStockForPush,
  sanitizeTransactionForPush,
  toRemoteTableName,
  type LocalSyncTableName,
  type RemoteSyncTableName,
} from '../domain/syncCore';
import {
  resolveCloudAdapter,
  resolveSupabaseCreds,
  type CloudAdapter,
} from './cloudPort';
import { upsertAndCheckPartnerLink } from './household';
import {
  ackSyncOutbox,
  claimSyncOutbox,
  subscribeOutboxCommits,
  type SyncOutboxEntry,
} from './syncOutbox';

const LAST_SYNCED_BALANCES_KEY = 'last_synced_account_balances_v1';
const DEFAULT_AUTO_SYNC_DEBOUNCE_MS = 1200;

let autoSyncTimer: ReturnType<typeof setTimeout> | null = null;
let autoSyncDebounceMs = DEFAULT_AUTO_SYNC_DEBOUNCE_MS;
let resyncRequested = false;
let activeSyncPromise: Promise<{
  status: 'success' | 'error';
  message: string;
  syncedAt?: string;
}> | null = null;

/**
 * Configures background auto-sync debounce timing (pass `null` to restore 1200ms).
 */
export function setAutoSyncDebounceMsForTests(ms: number | null): void {
  autoSyncDebounceMs = ms ?? DEFAULT_AUTO_SYNC_DEBOUNCE_MS;
}

export function resetSyncTimersForTests(): void {
  if (autoSyncTimer) {
    clearTimeout(autoSyncTimer);
    autoSyncTimer = null;
  }
  resyncRequested = false;
  activeSyncPromise = null;
}

/**
 * Debounced non-blocking background sync invoked automatically when `syncOutbox` commits.
 */
export function scheduleBackgroundAutoSync(): void {
  if (autoSyncTimer) {
    clearTimeout(autoSyncTimer);
  }

  autoSyncTimer = setTimeout(async () => {
    autoSyncTimer = null;
    try {
      const [autoSyncSet, isDemoSet] = await Promise.all([
        db.settings.get('auto_sync_enabled'),
        db.settings.get('is_demo_data'),
      ]);
      if (!autoSyncSet?.value || isDemoSet?.value) return;
      const adapter = await resolveCloudAdapter();
      if (!adapter) return;
      await syncWithSupabase();
    } catch {
      // Background sync fails silently; local DB and Sync Outbox remain intact
    }
  }, autoSyncDebounceMs);
}

subscribeOutboxCommits(() => {
  scheduleBackgroundAutoSync();
});

async function pullTableChecked(
  adapter: CloudAdapter,
  table: RemoteSyncTableName
): Promise<Record<string, unknown>[]> {
  const res = await adapter.tables.fetchTable(table);
  if (res.errorMessage) {
    throw new Error(`${table} pull: ${res.errorMessage}`);
  }
  return res.rows;
}

async function pushTableChecked(
  adapter: CloudAdapter,
  table: RemoteSyncTableName,
  rows: Record<string, unknown>[]
): Promise<void> {
  if (rows.length === 0) return;
  const res = await adapter.tables.upsertRows(table, rows);
  if (res.errorMessage) {
    throw new Error(`${table} sync: ${res.errorMessage}`);
  }
}

function collectUpsertIdSet(
  entries: SyncOutboxEntry[],
  table: LocalSyncTableName
): Set<string> {
  const ids = new Set<string>();
  for (const entry of entries) {
    if (entry.op === 'upsert' && entry.table === table) {
      ids.add(entry.rowId);
    }
  }
  return ids;
}

async function runSyncOnce(
  supabaseUrl?: string,
  supabaseAnonKey?: string
): Promise<{ status: 'success' | 'error'; message: string; syncedAt?: string }> {
  const adapter = await resolveCloudAdapter(supabaseUrl, supabaseAnonKey);
  if (!adapter) {
    const resolved = await resolveSupabaseCreds(supabaseUrl, supabaseAnonKey);
    if (!resolved.url || !resolved.anonKey) {
      return {
        status: 'error',
        message: 'Please enter both your Supabase Project URL and Anon Key.',
      };
    }
    return {
      status: 'error',
      message: 'Cloud client unavailable.',
    };
  }

  try {
    const { user: authUser, errorMessage: authErr } =
      await adapter.auth.getVerifiedUser();
    if (authErr || !authUser) {
      return {
        status: 'error',
        message:
          'Sign in with Google or Email first so cloud sync protects your data.',
      };
    }

    const myUid = authUser.id;
    const myEmail = (authUser.email || '').trim();
    const [userIdSet, userNameSet, userEmailSet, partnerNameSet, partnerEmailSet] =
      await Promise.all([
        db.settings.get('user_id'),
        db.settings.get('user_display_name'),
        db.settings.get('user_email'),
        db.settings.get('partner_name'),
        db.settings.get('partner_email'),
      ]);

    const resolvedEmail = myEmail || (userEmailSet?.value as string) || '';
    const resolvedUserName = deriveDisplayName({
      savedName: userNameSet?.value as string | undefined,
      metadataName:
        (authUser.userMetadata?.full_name as string | undefined) ||
        (authUser.userMetadata?.name as string | undefined) ||
        (authUser.userMetadata?.display_name as string | undefined),
      email: resolvedEmail,
    });
    const partnerEmail = (partnerEmailSet?.value as string) || '';
    const partnerName = (partnerNameSet?.value as string) || 'Partner';

    if (userIdSet?.value !== myUid) {
      await db.settings.put({ key: 'user_id', value: myUid });
    }

    // Register / refresh mutual partner link on cloud
    const linkState = await upsertAndCheckPartnerLink(adapter, {
      userId: myUid,
      userEmail: resolvedEmail,
      userName: resolvedUserName,
      partnerEmail,
      syncOwnLink: true,
    });

    if (linkState.confirmedPartnerName && partnerName === 'Partner') {
      await db.settings.put({
        key: 'partner_name',
        value: linkState.confirmedPartnerName,
      });
    }

    // Check if local DB still holds untouched sample demo data so sample balances never leak to cloud
    const isDemoSetting = await db.settings.get('is_demo_data');
    const isUntouchedDemo = Boolean(isDemoSetting?.value);

    const { entries: outboxEntries, highWatermarkSeq } = await claimSyncOutbox(
      db.syncOutbox
    );

    // 1. Flush pending deletes for own rows first (when not untouched demo)
    if (outboxEntries.length > 0 && !isUntouchedDemo) {
      const groupedDeletes = new Map<RemoteSyncTableName, string[]>();
      for (const entry of outboxEntries) {
        if (entry.op !== 'delete') continue;
        if (isPartnerOwned({ id: entry.rowId, ownerId: entry.ownerId }, myUid)) {
          continue;
        }
        const remoteTable = toRemoteTableName(entry.table);
        const list = groupedDeletes.get(remoteTable) || [];
        list.push(toRemoteId(entry.rowId, myUid));
        groupedDeletes.set(remoteTable, list);
      }

      for (const [remoteTable, remoteIds] of groupedDeletes.entries()) {
        const res = await adapter.tables.deleteOwnRows(
          remoteTable,
          myUid,
          remoteIds
        );
        if (res.errorMessage) {
          throw new Error(`${remoteTable} delete: ${res.errorMessage}`);
        }
      }
    }

    // 2. If sample demo data is untouched, probe cloud before clearing or zeroing local state
    if (isUntouchedDemo) {
      const probe = await adapter.tables.probeOwnAccounts(myUid);
      if (probe.errorMessage) {
        throw new Error(`accounts probe: ${probe.errorMessage}`);
      }

      if (probe.hasRows) {
        await withoutSyncOutbox(
          [
            db.accounts,
            db.transactions,
            db.budgets,
            db.recurring,
            db.cryptoHoldings,
            db.stockHoldings,
            db.loans,
            db.settings,
            db.syncOutbox,
          ],
          async () => {
            await Promise.all([
              db.accounts.clear(),
              db.transactions.clear(),
              db.budgets.clear(),
              db.recurring.clear(),
              db.cryptoHoldings.clear(),
              db.stockHoldings.clear(),
              db.loans.clear(),
              db.syncOutbox.clear(),
            ]);
            await db.settings.put({ key: 'is_demo_data', value: false });
          }
        );
      } else {
        await resetToZero();
      }
    }

    const [
      rawLocalAccounts,
      rawLocalTransactions,
      rawLocalBudgets,
      rawLocalRecurring,
      rawLocalCrypto,
      rawLocalStocks,
      rawLocalLoans,
      lastBalancesSet,
      lastSyncSet,
    ] = await Promise.all([
      db.accounts.toArray(),
      db.transactions.toArray(),
      db.budgets.toArray(),
      db.recurring.toArray(),
      db.cryptoHoldings.toArray(),
      db.stockHoldings.toArray(),
      db.loans.toArray(),
      db.settings.get(LAST_SYNCED_BALANCES_KEY),
      db.settings.get('last_supabase_sync'),
    ]);

    const lastSyncedBalances: Record<string, number> =
      lastBalancesSet?.value && typeof lastBalancesSet.value === 'object'
        ? { ...(lastBalancesSet.value as Record<string, number>) }
        : {};

    // Pull accounts first so shared balances reconcile delta-safely before pushing
    const remoteAccountsPre = await pullTableChecked(adapter, 'accounts');
    const remoteAccountMap = new Map<string, Record<string, unknown>>(
      remoteAccountsPre.map((raw) => [String(raw.id), raw])
    );

    const ownLocalAccounts = rawLocalAccounts.filter(
      (acc) => !isPartnerOwned(acc, myUid)
    );
    const reconciledOwnAccounts = reconcileOwnAccountBalances(
      ownLocalAccounts,
      remoteAccountMap,
      lastSyncedBalances,
      myUid
    );

    const partnerPatches = buildPartnerSharedBalancePatches(
      rawLocalAccounts,
      remoteAccountMap,
      lastSyncedBalances,
      myUid
    );
    for (const patch of partnerPatches) {
      const updateRes = await adapter.tables.updateRow('accounts', patch.id, {
        balance: patch.balance,
      });
      if (updateRes.errorMessage) {
        throw new Error(`accounts shared update: ${updateRes.errorMessage}`);
      }
    }

    const hasCompletedInitialSync = Boolean(lastSyncSet?.value);
    const ownerEmail = resolvedEmail;

    const filterPendingUpserts = <T extends { id: string; ownerId?: string }>(
      rows: T[],
      table: LocalSyncTableName,
      alwaysIncludeIds?: ReadonlySet<string>
    ): T[] => {
      const ownRows = rows.filter((row) => !isPartnerOwned(row, myUid));
      if (!hasCompletedInitialSync) {
        return ownRows;
      }
      const queuedIds = collectUpsertIdSet(outboxEntries, table);
      if (queuedIds.size === 0 && (!alwaysIncludeIds || alwaysIncludeIds.size === 0)) {
        return [];
      }
      return ownRows.filter(
        (row) => queuedIds.has(row.id) || Boolean(alwaysIncludeIds?.has(row.id))
      );
    };

    const balanceChangedOwnAccountIds = new Set<string>();
    const ownById = new Map(ownLocalAccounts.map((acc) => [acc.id, acc]));
    for (const acc of reconciledOwnAccounts) {
      if (ownById.get(acc.id)?.balance !== acc.balance) {
        balanceChangedOwnAccountIds.add(acc.id);
      }
    }

    const accountsToPush = filterPendingUpserts(
      reconciledOwnAccounts,
      'accounts',
      balanceChangedOwnAccountIds
    );
    const txToPush = filterPendingUpserts(rawLocalTransactions, 'transactions');
    const budgetsToPush = filterPendingUpserts(rawLocalBudgets, 'budgets');
    const recurringToPush = filterPendingUpserts(rawLocalRecurring, 'recurring');
    const cryptoToPush = filterPendingUpserts(rawLocalCrypto, 'cryptoHoldings');
    const stocksToPush = filterPendingUpserts(rawLocalStocks, 'stockHoldings');
    const loansToPush = filterPendingUpserts(rawLocalLoans, 'loans');

    await Promise.all([
      pushTableChecked(
        adapter,
        'accounts',
        accountsToPush.map((acc) => sanitizeAccountForPush(acc, myUid, ownerEmail))
      ),
      pushTableChecked(
        adapter,
        'transactions',
        txToPush.map((tx) => sanitizeTransactionForPush(tx, myUid))
      ),
      pushTableChecked(
        adapter,
        'budgets',
        budgetsToPush.map((b) => sanitizeBudgetForPush(b, myUid))
      ),
      pushTableChecked(
        adapter,
        'recurring',
        recurringToPush.map((r) => sanitizeRecurringForPush(r, myUid))
      ),
      pushTableChecked(
        adapter,
        'crypto_holdings',
        cryptoToPush.map((c) => sanitizeCryptoForPush(c, myUid))
      ),
      pushTableChecked(
        adapter,
        'stock_holdings',
        stocksToPush.map((s) => sanitizeStockForPush(s, myUid))
      ),
      pushTableChecked(
        adapter,
        'loans',
        loansToPush.map((l) => sanitizeLoanForPush(l, myUid))
      ),
    ]);

    // Acknowledge pushed outbox entries up to claimed watermark (preserving concurrent edits)
    await ackSyncOutbox(db.syncOutbox, highWatermarkSeq);

    // 3. Pull merged cloud state & apply cleanly without echoing back to syncOutbox
    const [
      remoteAccountsRaw,
      remoteTransactionsRaw,
      remoteBudgetsRaw,
      remoteRecurringRaw,
      remoteCryptoRaw,
      remoteStocksRaw,
      remoteLoansRaw,
    ] = await Promise.all([
      pullTableChecked(adapter, 'accounts'),
      pullTableChecked(adapter, 'transactions'),
      pullTableChecked(adapter, 'budgets'),
      pullTableChecked(adapter, 'recurring'),
      pullTableChecked(adapter, 'crypto_holdings'),
      pullTableChecked(adapter, 'stock_holdings'),
      pullTableChecked(adapter, 'loans'),
    ]);

    const mapped = mapPulledCloudSnapshot(
      {
        accounts: remoteAccountsRaw,
        transactions: remoteTransactionsRaw,
        budgets: remoteBudgetsRaw,
        recurring: remoteRecurringRaw,
        cryptoHoldings: remoteCryptoRaw,
        stockHoldings: remoteStocksRaw,
        loans: remoteLoansRaw,
      },
      myUid
    );

    const applyRemote = async <T extends { id: string }>(
      table: Table<T>,
      rows: T[],
      dirtyIds?: ReadonlySet<string>
    ) => {
      const safeRows = dirtyIds?.size
        ? rows.filter((row) => !dirtyIds.has(row.id))
        : rows;
      if (safeRows.length > 0) await table.bulkPut(safeRows);
    };

    const syncedAt = new Date().toISOString();
    await withoutSyncOutbox(
      [
        db.accounts,
        db.transactions,
        db.budgets,
        db.recurring,
        db.cryptoHoldings,
        db.stockHoldings,
        db.loans,
        db.settings,
        db.syncOutbox,
      ],
      async () => {
        const remainingOutbox = await db.syncOutbox.toArray();
        const dirtyByTable = new Map<LocalSyncTableName, Set<string>>();
        for (const entry of remainingOutbox) {
          const set = dirtyByTable.get(entry.table) ?? new Set<string>();
          set.add(entry.rowId);
          dirtyByTable.set(entry.table, set);
        }

        const stalePartnerAccs = findStalePartnerIds(
          rawLocalAccounts,
          new Set(mapped.accounts.map((a) => a.id)),
          myUid
        );
        const stalePartnerTxs = findStalePartnerIds(
          rawLocalTransactions,
          new Set(mapped.transactions.map((t) => t.id)),
          myUid
        );

        if (stalePartnerAccs.length > 0) {
          await db.accounts.bulkDelete(stalePartnerAccs);
        }
        if (stalePartnerTxs.length > 0) {
          await db.transactions.bulkDelete(stalePartnerTxs);
        }

        await Promise.all([
          applyRemote<Account>(
            db.accounts,
            mapped.accounts,
            dirtyByTable.get('accounts')
          ),
          applyRemote<Transaction>(
            db.transactions,
            mapped.transactions,
            dirtyByTable.get('transactions')
          ),
          applyRemote<Budget>(
            db.budgets,
            mapped.budgets,
            dirtyByTable.get('budgets')
          ),
          applyRemote<RecurringBill>(
            db.recurring,
            mapped.recurring,
            dirtyByTable.get('recurring')
          ),
          applyRemote<CryptoHolding>(
            db.cryptoHoldings,
            mapped.cryptoHoldings,
            dirtyByTable.get('cryptoHoldings')
          ),
          applyRemote<StockHolding>(
            db.stockHoldings,
            mapped.stockHoldings,
            dirtyByTable.get('stockHoldings')
          ),
          applyRemote<OlaLoan>(
            db.loans,
            mapped.loans,
            dirtyByTable.get('loans')
          ),
        ]);

        const mergedSyncedBalances: Record<string, number> = {
          ...mapped.nextSyncedBalances,
        };
        const dirtyAccounts = dirtyByTable.get('accounts');
        if (dirtyAccounts) {
          for (const dirtyAccId of dirtyAccounts) {
            if (lastSyncedBalances[dirtyAccId] !== undefined) {
              mergedSyncedBalances[dirtyAccId] = lastSyncedBalances[dirtyAccId];
            } else {
              delete mergedSyncedBalances[dirtyAccId];
            }
          }
        }

        await db.settings.put({
          key: LAST_SYNCED_BALANCES_KEY,
          value: mergedSyncedBalances,
        });
        await db.settings.put({ key: 'last_supabase_sync', value: syncedAt });
      }
    );

    return {
      status: 'success',
      message: `Synced securely (${mapped.accounts.length} accounts, ${mapped.transactions.length} transactions).`,
      syncedAt,
    };
  } catch (err: unknown) {
    const message =
      err instanceof Error
        ? err.message
        : 'Could not reach Supabase. Run the SQL Setup script in your Supabase SQL Editor first.';
    return {
      status: 'error',
      message,
    };
  }
}

export async function syncWithSupabase(
  supabaseUrl?: string,
  supabaseAnonKey?: string
): Promise<{ status: 'success' | 'error'; message: string; syncedAt?: string }> {
  if (activeSyncPromise) {
    resyncRequested = true;
    return activeSyncPromise;
  }

  const execute = async (): Promise<{
    status: 'success' | 'error';
    message: string;
    syncedAt?: string;
  }> => {
    let result = await runSyncOnce(supabaseUrl, supabaseAnonKey);
    while (resyncRequested && result.status === 'success') {
      resyncRequested = false;
      result = await runSyncOnce(supabaseUrl, supabaseAnonKey);
    }
    resyncRequested = false;
    return result;
  };

  activeSyncPromise = execute().finally(() => {
    activeSyncPromise = null;
  });
  return activeSyncPromise;
}
