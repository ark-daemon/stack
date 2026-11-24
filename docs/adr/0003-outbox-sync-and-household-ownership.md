# Sync Outbox Persistence Seam & Explicit Household Ownership

All financial data mutations (accounts, pockets, transactions, budgets, recurring bills, crypto holdings, stock holdings, OLA loans, and restored JSON Backup Snapshots) are captured automatically at the Dexie IndexedDB layer (`DBCore` middleware in `version(4)`) into a transactional `syncOutbox` table, and partner ownership is tracked via explicit `ownerId` fields instead of `'::'` string slicing.

## Context

Previously, domain functions and UI views each manually called `scheduleBackgroundAutoSync()` and `queuePendingRemoteDelete()` after database writes. Several asset flows (`addCryptoHolding`, `addStockHolding`, `updateStockHoldingPrice`, `refreshCryptoPortfolioPrices`, `importFullBackupJson`) omitted those calls and silently missed background sync, while delete queues lived as an uncoalesced array in `settings`. Partner ownership detection and household identity (`'Captain'` vs `'You'`) were similarly duplicated across `App.tsx`, `AccountCard.tsx`, `AccountPickerSubSheet.tsx`, `PartnerAuthModal.tsx`, and `sync.ts`.

## Decision

1. **Persistence-Level Sync Outbox**: Dexie `version(4)` adds a `syncOutbox` table (`++seq, [table+rowId]`) updated inside the same IndexedDB `readwrite` transaction via `DBCore` middleware. Concurrent edits increment `seq` monotonically so an in-flight push acknowledges only `seq <= highWatermark`. Sync pulls and demo/seed resets (`restoreSampleData`, `resetToZero`) execute inside `withoutSyncOutbox(...)`, preventing echo pushes.
2. **Explicit `ownerId` Ownership Seam**: Partner ownership lives in `domain/ownership.ts`, checking `ownerId` against the household `userId` with a legacy fallback (`version(4).upgrade` + backup import normalization) for un-stamped `'::'` IDs.
3. **Cloud & Household Adapter Seams**: Cloud transport implements `CloudAdapter` (`supabaseCloudAdapter` for production, `memoryCloudAdapter` for offline tests), while `household.ts` unifies display name resolution (`user_display_name`, else email prefix, else `'You'`).

## Trade-offs & Reversibility

- `DBCore` pre-queries existing rows before `delete` / `deleteRange` so partner deletes never enqueue remote deletions; bulk clear speed trades a small indexed read for cross-tenant safety.
- Switching back to manual outbox calls is straightforward because `syncOutbox` is purely a local client queue table with no remote schema dependency.
