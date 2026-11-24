import type Dexie from 'dexie';
import type { DBCore, DBCoreTransaction, Middleware, Table } from 'dexie';
import {
  SYNC_TABLE_DESCRIPTORS,
  type LocalSyncTableName,
} from '../domain/syncCore';

export interface SyncOutboxEntry {
  seq?: number;
  tableRowKey: string;
  table: LocalSyncTableName;
  rowId: string;
  op: 'upsert' | 'delete';
  ownerId?: string;
  updatedAt: string;
}

const SYNCED_LOCAL_TABLE_SET = new Set<string>(
  SYNC_TABLE_DESCRIPTORS.map((descriptor) => descriptor.localName)
);

const suppressedTransactions = new WeakSet<object>();
const dirtyCommittedTransactions = new WeakSet<object>();
const commitListeners = new Set<() => void>();

interface PendingOutboxWrite {
  rowId: string;
  op: 'upsert' | 'delete';
  ownerId?: string;
}

function notifyCommitListeners(): void {
  for (const listener of commitListeners) {
    try {
      listener();
    } catch {
      // Listeners must not break database completion handling
    }
  }
}

function scheduleCommitNotification(trans: DBCoreTransaction): void {
  if (dirtyCommittedTransactions.has(trans)) return;
  dirtyCommittedTransactions.add(trans);

  const eventTarget = trans as unknown as Partial<EventTarget>;
  if (typeof eventTarget.addEventListener === 'function') {
    eventTarget.addEventListener('complete', () => notifyCommitListeners(), {
      once: true,
    });
    return;
  }

  queueMicrotask(notifyCommitListeners);
}

/**
 * Registers a listener fired once per committed readwrite IndexedDB transaction
 * that appended entries to `syncOutbox`.
 */
export function subscribeOutboxCommits(listener: () => void): () => void {
  commitListeners.add(listener);
  return () => {
    commitListeners.delete(listener);
  };
}

/**
 * Installs a persistence-level Dexie `DBCore` seam that atomically captures every
 * write and delete across financial tables into `syncOutbox` inside the same transaction.
 */
export function createSyncOutboxMiddleware(): Middleware<DBCore> {
  return {
    stack: 'dbcore',
    level: 1,
    name: 'StakdSyncOutbox',
    create(downCore) {
      const hasOutboxStore = downCore.schema.tables.some(
        (tableSchema) => tableSchema.name === 'syncOutbox'
      );

      async function appendOutboxEntries(
        tableName: LocalSyncTableName,
        trans: DBCoreTransaction,
        entries: PendingOutboxWrite[]
      ): Promise<void> {
        if (entries.length === 0 || !hasOutboxStore) return;

        // Keep only the last operation per row within the same batch
        const deduped = new Map<string, PendingOutboxWrite>();
        for (const entry of entries) {
          deduped.set(entry.rowId, entry);
        }

        const outboxTable = downCore.table('syncOutbox');
        const keyIndex = outboxTable.schema.indexes.find(
          (idx) => idx.name === 'tableRowKey'
        );

        const seqsToDelete: number[] = [];
        if (keyIndex) {
          const queries = Array.from(deduped.keys()).map((rowId) => {
            const tableRowKey = `${tableName}:${rowId}`;
            return outboxTable.query({
              trans,
              values: false,
              query: {
                index: keyIndex,
                range: {
                  type: 1, // DBCoreRangeType.Equal
                  lower: tableRowKey,
                  upper: tableRowKey,
                },
              },
            });
          });
          const results = await Promise.all(queries);
          for (const res of results) {
            for (const seqKey of res.result) {
              if (typeof seqKey === 'number') {
                seqsToDelete.push(seqKey);
              }
            }
          }
        }

        if (seqsToDelete.length > 0) {
          await outboxTable.mutate({
            type: 'delete',
            trans,
            keys: seqsToDelete,
          });
        }

        const updatedAt = new Date().toISOString();
        const records: Omit<SyncOutboxEntry, 'seq'>[] = Array.from(
          deduped.values()
        ).map((entry) => ({
          tableRowKey: `${tableName}:${entry.rowId}`,
          table: tableName,
          rowId: entry.rowId,
          op: entry.op,
          ...(entry.ownerId ? { ownerId: entry.ownerId } : {}),
          updatedAt,
        }));

        await outboxTable.mutate({
          type: 'add',
          trans,
          values: records,
        });

        scheduleCommitNotification(trans);
      }

      return {
        ...downCore,
        transaction(stores, mode, options) {
          const needsOutbox =
            hasOutboxStore &&
            mode === 'readwrite' &&
            !stores.includes('syncOutbox') &&
            stores.some((storeName) => SYNCED_LOCAL_TABLE_SET.has(storeName));

          const targetStores = needsOutbox ? [...stores, 'syncOutbox'] : stores;
          return downCore.transaction(targetStores, mode, options);
        },
        table(tableName) {
          const downTable = downCore.table(tableName);
          if (!hasOutboxStore || !SYNCED_LOCAL_TABLE_SET.has(tableName)) {
            return downTable;
          }

          const syncedTableName = tableName as LocalSyncTableName;

          return {
            ...downTable,
            async mutate(req) {
              const transMode = (req.trans as { mode?: string }).mode;
              if (
                suppressedTransactions.has(req.trans) ||
                transMode === 'versionchange'
              ) {
                return downTable.mutate(req);
              }

              if (req.type === 'delete') {
                const existingRows =
                  req.keys.length > 0
                    ? ((await downTable.getMany({
                        trans: req.trans,
                        keys: req.keys,
                      })) as Array<{ ownerId?: string } | undefined>)
                    : [];

                const res = await downTable.mutate(req);
                const writes: PendingOutboxWrite[] = [];
                for (let i = 0; i < req.keys.length; i += 1) {
                  if (res.failures && res.failures[i]) continue;
                  const existing = existingRows[i];
                  if (!existing) continue;
                  writes.push({
                    rowId: String(req.keys[i]),
                    op: 'delete',
                    ownerId:
                      typeof existing.ownerId === 'string'
                        ? existing.ownerId
                        : undefined,
                  });
                }
                await appendOutboxEntries(syncedTableName, req.trans, writes);
                return res;
              }

              if (req.type === 'deleteRange') {
                const existingQuery = await downTable.query({
                  trans: req.trans,
                  values: true,
                  query: {
                    index: downTable.schema.primaryKey,
                    range: req.range,
                  },
                });
                const res = await downTable.mutate(req);
                if (res.numFailures === 0 && existingQuery.result.length > 0) {
                  const writes: PendingOutboxWrite[] = [];
                  for (const row of existingQuery.result as Array<{
                    id?: unknown;
                    ownerId?: unknown;
                  }>) {
                    if (row?.id == null) continue;
                    writes.push({
                      rowId: String(row.id),
                      op: 'delete',
                      ownerId:
                        typeof row.ownerId === 'string'
                          ? row.ownerId
                          : undefined,
                    });
                  }
                  await appendOutboxEntries(syncedTableName, req.trans, writes);
                }
                return res;
              }

              // 'add' or 'put'
              const res = await downTable.mutate(req);
              const writes: PendingOutboxWrite[] = [];
              for (let i = 0; i < req.values.length; i += 1) {
                if (res.failures && res.failures[i]) continue;
                const value = req.values[i] as
                  | { id?: unknown; ownerId?: unknown }
                  | undefined;
                const resolvedKey =
                  res.results?.[i] ?? req.keys?.[i] ?? value?.id;
                if (resolvedKey == null) continue;
                writes.push({
                  rowId: String(resolvedKey),
                  op: 'upsert',
                  ownerId:
                    typeof value?.ownerId === 'string'
                      ? value.ownerId
                      : undefined,
                });
              }
              await appendOutboxEntries(syncedTableName, req.trans, writes);
              return res;
            },
          };
        },
      };
    },
  };
}

/**
 * Executes a local write transaction while suppressing `syncOutbox` capture and
 * background auto-sync triggers (used for remote sync pulls and demo seed resets).
 */
export async function runWithoutSyncOutbox<T>(
  database: Dexie,
  tables: readonly Table[],
  work: () => Promise<T> | T
): Promise<T> {
  return database.transaction('rw', tables as Table[], async (tx) => {
    const idbTrans = (tx as unknown as { idbtrans?: object }).idbtrans;
    if (idbTrans) {
      suppressedTransactions.add(idbTrans);
    }
    return work();
  });
}

/**
 * Reads all coalesced outbox entries sorted monotonically along with the high watermark sequence.
 */
export async function claimSyncOutbox(
  outboxTable: Table<SyncOutboxEntry, number>
): Promise<{ entries: SyncOutboxEntry[]; highWatermarkSeq: number }> {
  const entries = await outboxTable.orderBy('seq').toArray();
  const highWatermarkSeq = entries.reduce(
    (max, entry) => Math.max(max, entry.seq ?? 0),
    0
  );
  return { entries, highWatermarkSeq };
}

/**
 * Acknowledges pushed outbox entries up to `highWatermarkSeq`, preserving any
 * concurrent local edits written while network sync was in flight.
 */
export async function ackSyncOutbox(
  outboxTable: Table<SyncOutboxEntry, number>,
  highWatermarkSeq: number
): Promise<void> {
  if (highWatermarkSeq <= 0) return;
  await outboxTable.where('seq').belowOrEqual(highWatermarkSeq).delete();
}
