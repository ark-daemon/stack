import 'fake-indexeddb/auto';
import { createElement } from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import Dexie from 'dexie';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { App } from '../App';
import { db } from '../db';
import { PRESET_ACCOUNTS, resetToZero, restoreSampleData } from '../db/seed';
import {
  addCryptoHolding,
  addStockHolding,
  closePocketAndRefund,
  createPocket,
  removeCryptoHolding,
  updateAccountSpendable,
  updateStockHoldingPrice,
} from '../domain/accounts';
import { recordTransaction, reverseTransaction } from '../domain/ledger';
import {
  createOlaLoan,
  deleteOlaLoan,
  payOlaInstallment,
} from '../domain/loans';
import {
  createMemoryCloudAdapter,
  createMemoryCloudBackend,
} from './adapters/memoryCloudAdapter';
import { importFullBackupJson } from './backup';
import { configureCloudAdapterForTests } from './cloudPort';
import {
  acceptPartnerInvite,
  getPartnerProfile,
  resolveActiveActorIdentity,
  savePartnerProfile,
} from './household';
import {
  resetSyncTimersForTests,
  setAutoSyncDebounceMsForTests,
  syncWithSupabase,
} from './sync';

async function resetLocalDatabase(): Promise<void> {
  resetSyncTimersForTests();
  await db.delete();
  await db.open();
}

async function seedMinimalAccounts(): Promise<void> {
  await resetToZero();
}

describe('Sync Outbox, Household Ownership, and Backup integration seams', () => {
  beforeEach(async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockRejectedValue(new Error('Offline in integration tests'))
    );
    configureCloudAdapterForTests(null);
    setAutoSyncDebounceMsForTests(null);
    await resetLocalDatabase();
  });

  afterEach(() => {
    resetSyncTimersForTests();
    configureCloudAdapterForTests(null);
    setAutoSyncDebounceMsForTests(null);
    vi.unstubAllGlobals();
  });

  test('DBCore Sync Outbox automatically captures and coalesces writes & deletes across all 7 financial tables', async () => {
    await seedMinimalAccounts();
    expect(await db.syncOutbox.count()).toBe(0);

    await updateAccountSpendable('gotyme', 5000);
    await updateAccountSpendable('gotyme', 7500);

    const tx = await recordTransaction({
      id: 'tx-coalesce-1',
      amount: 500,
      currency: 'PHP',
      type: 'expense',
      category: 'Food',
      sourceAccountId: 'gotyme',
    });

    const pocket = await createPocket(
      (await db.accounts.get('gotyme'))!,
      { name: 'Travel Stash', initialBalance: 1000, targetAmount: 5000 }
    );
    await closePocketAndRefund('gotyme', pocket);

    const btc = await addCryptoHolding({ symbol: 'USDT', amount: 10 });
    await removeCryptoHolding(btc.id);

    const stock = await addStockHolding({
      symbol: 'JFC',
      market: 'PSE',
      shares: 5,
      price: 250,
      usdToPhp: 56,
    });
    await updateStockHoldingPrice(stock.id, 260, 56);

    const loan = await createOlaLoan({
      appName: 'Billease',
      principalReceived: 3000,
      installmentAmount: 1100,
      totalInstallments: 3,
      paidInstallments: 0,
      frequency: 'monthly',
      nextDueDate: '2026-12-01T00:00:00.000Z',
      paymentAccountId: 'gotyme',
    });
    await payOlaInstallment(loan.id);
    await deleteOlaLoan(loan.id);

    await db.budgets.put({
      id: 'b-food',
      category: 'Food',
      limitAmount: 6000,
      period: 'monthly',
    });
    await db.recurring.put({
      id: 'rec-internet',
      name: 'Fiber',
      amount: 1500,
      accountId: 'gotyme',
      category: 'Bills',
      recurrence: 'monthly',
      nextDueDate: '2026-12-05T00:00:00.000Z',
    });

    await reverseTransaction(tx.id);

    const entries = await db.syncOutbox.orderBy('seq').toArray();
    const byKey = new Map(entries.map((e) => [e.tableRowKey, e]));

    expect(byKey.get('accounts:gotyme')?.op).toBe('upsert');
    expect(entries.filter((e) => e.tableRowKey === 'accounts:gotyme')).toHaveLength(1);
    expect(byKey.get(`accounts:${pocket.id}`)?.op).toBe('delete');
    expect(byKey.get(`transactions:${tx.id}`)?.op).toBe('delete');
    expect(byKey.get(`cryptoHoldings:${btc.id}`)?.op).toBe('delete');
    expect(byKey.get(`stockHoldings:${stock.id}`)?.op).toBe('upsert');
    expect(byKey.get(`loans:${loan.id}`)?.op).toBe('delete');
    expect(byKey.get('budgets:b-food')?.op).toBe('upsert');
    expect(byKey.get('recurring:rec-internet')?.op).toBe('upsert');
    expect(await db.settings.get('pending_remote_deletes_v1')).toBeUndefined();
  });

  test('upgrades v3 database: migrates pending_remote_deletes_v1 into syncOutbox and backfills legacy :: ownerIds', async () => {
    db.close();
    await Dexie.delete('StackDatabase');

    const v3 = new Dexie('StackDatabase');
    v3.version(3).stores({
      accounts: 'id, name, type, parentAccountId, isShared',
      transactions: 'id, type, category, sourceAccountId, targetAccountId, date',
      budgets: 'id, category',
      recurring: 'id, nextDueDate',
      cryptoHoldings: 'id, symbol',
      stockHoldings: 'id, symbol, market',
      loans: 'id, appName, status, nextDueDate',
      settings: 'key',
    });
    await v3.open();
    await v3.table('accounts').put({
      id: 'partner-2::gotyme',
      name: 'Partner GoTyme',
      type: 'bank',
      balance: 2000,
      currency: 'PHP',
      gradient: 'g',
      isShared: true,
    });
    await v3.table('transactions').put({
      id: 'partner-2::tx-legacy',
      amount: 100,
      currency: 'PHP',
      type: 'expense',
      category: 'Food',
      sourceAccountId: 'partner-2::gotyme',
      date: '2026-11-17T00:00:00.000Z',
    });
    await v3.table('settings').put({
      key: 'pending_remote_deletes_v1',
      value: [
        { table: 'crypto_holdings', id: 'legacy-btc' },
        { table: 'budgets', id: 'legacy-budget' },
        { table: 'budgets', id: 'legacy-budget' },
      ],
    });
    v3.close();

    await db.open();

    const upgradedAcc = await db.accounts.get('partner-2::gotyme');
    const upgradedTx = await db.transactions.get('partner-2::tx-legacy');
    const outbox = await db.syncOutbox.orderBy('seq').toArray();

    expect(upgradedAcc?.ownerId).toBe('partner-2');
    expect(upgradedTx?.ownerId).toBe('partner-2');
    expect(await db.settings.get('pending_remote_deletes_v1')).toBeUndefined();
    expect(outbox.map((e) => [e.table, e.rowId, e.op])).toEqual([
      ['cryptoHoldings', 'legacy-btc', 'delete'],
      ['budgets', 'legacy-budget', 'delete'],
    ]);
  });

  test('demo resets and cloud sync pulls never generate echo writes in syncOutbox', async () => {
    const backend = createMemoryCloudBackend();
    const adapter = createMemoryCloudAdapter(backend, {
      id: 'u-pull',
      email: 'puller@test.ph',
    });
    configureCloudAdapterForTests(async () => adapter);

    backend.tables.accounts.set('u-pull::gotyme', {
      id: 'u-pull::gotyme',
      owner_id: 'u-pull',
      ownerId: 'u-pull',
      name: 'GoTyme Bank',
      type: 'bank',
      balance: 15000,
      currency: 'PHP',
    });

    await restoreSampleData();
    expect(await db.syncOutbox.count()).toBe(0);

    const res = await syncWithSupabase();
    expect(res.status).toBe('success');
    expect((await db.accounts.get('gotyme'))?.balance).toBe(15000);
    expect(await db.syncOutbox.count()).toBe(0);

    await resetToZero();
    expect(await db.syncOutbox.count()).toBe(0);
  });

  test('ackSyncOutbox preserves concurrent edits written while cloud upload is in flight', async () => {
    await seedMinimalAccounts();
    const backend = createMemoryCloudBackend();
    const adapter = createMemoryCloudAdapter(backend, {
      id: 'u-conc',
      email: 'conc@test.ph',
    });
    configureCloudAdapterForTests(async () => adapter);

    // Complete initial sync cleanly
    await syncWithSupabase();

    let triggeredInFlightWrite = false;
    backend.beforeTableUpsert = async (table) => {
      if (table === 'accounts' && !triggeredInFlightWrite) {
        triggeredInFlightWrite = true;
        await db.accounts.update('gcash', { balance: 4321 });
      }
    };

    await db.accounts.update('gotyme', { balance: 9999 });
    const firstSync = await syncWithSupabase();
    expect(firstSync.status).toBe('success');
    expect(triggeredInFlightWrite).toBe(true);

    // Concurrently written gcash edit survived ackSyncOutbox
    const remaining = await db.syncOutbox.toArray();
    expect(remaining.some((e) => e.rowId === 'gcash')).toBe(true);

    const secondSync = await syncWithSupabase();
    expect(secondSync.status).toBe('success');
    expect(await db.syncOutbox.count()).toBe(0);
    expect(backend.tables.accounts.get('u-conc::gcash')?.balance).toBe(4321);
  });

  test('Backup Snapshot restore clears is_demo_data, normalizes legacy :: ownerIds, and auto-syncs all tables', async () => {
    await restoreSampleData();
    expect((await db.settings.get('is_demo_data'))?.value).toBe(true);

    const backend = createMemoryCloudBackend();
    const adapter = createMemoryCloudAdapter(backend, {
      id: 'u-bak',
      email: 'bak@test.ph',
    });
    configureCloudAdapterForTests(async () => adapter);
    setAutoSyncDebounceMsForTests(5);

    await savePartnerProfile({ userId: 'u-bak', autoSyncEnabled: true });

    const snapshot = {
      version: 3,
      exportedAt: '2026-11-18T00:00:00.000Z',
      accounts: [
        {
          id: 'gotyme',
          name: 'Restored GoTyme',
          type: 'bank',
          balance: 8888,
          currency: 'PHP',
          gradient: 'g',
        },
        {
          id: 'partner-9::shared-maya',
          name: 'Legacy Partner Maya',
          type: 'wallet',
          balance: 3333,
          currency: 'PHP',
          gradient: 'g',
          isShared: true,
        },
      ],
      transactions: [
        {
          id: 'tx-restored',
          amount: 120,
          currency: 'PHP',
          type: 'expense',
          category: 'Food',
          sourceAccountId: 'gotyme',
          date: '2026-11-18T01:00:00.000Z',
        },
      ],
      budgets: [
        {
          id: 'b-restored',
          category: 'Food',
          limitAmount: 4500,
          period: 'monthly',
        },
      ],
      recurring: [
        {
          id: 'rec-restored',
          name: 'Rent',
          amount: 12000,
          accountId: 'gotyme',
          category: 'Bills',
          recurrence: 'monthly',
          nextDueDate: '2026-12-01T00:00:00.000Z',
        },
      ],
      cryptoHoldings: [
        {
          id: 'c-restored',
          symbol: 'ETH',
          amount: 1.5,
          lastPriceUsd: 3000,
          updatedAt: '2026-11-18T00:00:00.000Z',
        },
      ],
      stockHoldings: [
        {
          id: 's-restored',
          symbol: 'ALI',
          name: 'Ayala Land',
          market: 'PSE',
          shares: 100,
          avgCost: 30,
          currentPrice: 32,
          currency: 'PHP',
          updatedAt: '2026-11-18T00:00:00.000Z',
        },
      ],
      loans: [
        {
          id: 'l-restored',
          appName: 'GLoan',
          principalReceived: 5000,
          installmentAmount: 1000,
          totalInstallments: 6,
          paidInstallments: 1,
          frequency: 'monthly',
          nextDueDate: '2026-12-10T00:00:00.000Z',
          paymentAccountId: 'gotyme',
          status: 'active',
          createdAt: '2026-11-01T00:00:00.000Z',
        },
      ],
    };

    const result = await importFullBackupJson(JSON.stringify(snapshot), 'replace');
    expect(result).toEqual({ accountsCount: 2, transactionsCount: 1 });
    expect((await db.settings.get('is_demo_data'))?.value).toBe(false);
    expect((await db.accounts.get('partner-9::shared-maya'))?.ownerId).toBe(
      'partner-9'
    );

    await waitFor(() => {
      expect(backend.tables.accounts.get('u-bak::gotyme')?.balance).toBe(8888);
      expect(backend.tables.transactions.has('u-bak::tx-restored')).toBe(true);
      expect(backend.tables.budgets.has('u-bak::b-restored')).toBe(true);
      expect(backend.tables.recurring.has('u-bak::rec-restored')).toBe(true);
      expect(backend.tables.crypto_holdings.has('u-bak::c-restored')).toBe(true);
      expect(backend.tables.stock_holdings.has('u-bak::s-restored')).toBe(true);
      expect(backend.tables.loans.has('u-bak::l-restored')).toBe(true);
    });

    // Partner legacy row was preserved locally and never pushed as own
    expect(backend.tables.accounts.has('u-bak::partner-9::shared-maya')).toBe(
      false
    );
  });

  test('enforces mutual partner confirmation, shared balance delta sync, and unshare pruning across two devices', async () => {
    const sharedCloudBackend = createMemoryCloudBackend();
    const aliceAdapter = createMemoryCloudAdapter(sharedCloudBackend, {
      id: 'uid-alice',
      email: 'alice@household.ph',
    });
    const bobAdapter = createMemoryCloudAdapter(sharedCloudBackend, {
      id: 'uid-bob',
      email: 'bob@household.ph',
    });

    // Step 1: Alice shares GoTyme and syncs to cloud (inviting Bob)
    configureCloudAdapterForTests(async () => aliceAdapter);
    await seedMinimalAccounts();
    await updateAccountSpendable('gotyme', 10000);
    await db.accounts.update('gotyme', { isShared: true, sharedWithPartner: 'Bob' });
    await savePartnerProfile({
      userName: 'Alice',
      userEmail: 'alice@household.ph',
      partnerEmail: 'bob@household.ph',
    });
    expect((await syncWithSupabase()).status).toBe('success');

    // Step 2: Fresh Bob device before mutual confirmation cannot pull Alice's shared wallet
    await resetLocalDatabase();
    configureCloudAdapterForTests(async () => bobAdapter);
    await seedMinimalAccounts();
    await savePartnerProfile({
      userName: 'Bob',
      userEmail: 'bob@household.ph',
    });
    expect((await syncWithSupabase()).status).toBe('success');
    expect(await db.accounts.get('uid-alice::gotyme')).toBeUndefined();

    // Incoming invite should be detected cleanly
    const bobProfileBefore = await getPartnerProfile();
    expect(bobProfileBefore.partnerConfirmed).toBe(false);
    expect(bobProfileBefore.incomingPartnerInvite).toEqual({
      email: 'alice@household.ph',
      displayName: 'Alice',
    });

    // Step 3: Bob accepts invite -> pulls Alice's shared GoTyme with explicit ownerId
    await acceptPartnerInvite('alice@household.ph', 'Alice');
    expect((await syncWithSupabase()).status).toBe('success');
    const pulledAliceAcc = await db.accounts.get('uid-alice::gotyme');
    expect(pulledAliceAcc?.ownerId).toBe('uid-alice');
    expect(pulledAliceAcc?.balance).toBe(10000);

    // Step 4: Bob spends 1,200 from Alice's shared GoTyme -> synced delta updates cloud to 8,800
    await recordTransaction({
      id: 'tx-bob-shared',
      amount: 1200,
      currency: 'PHP',
      type: 'expense',
      category: 'Groceries',
      sourceAccountId: 'uid-alice::gotyme',
    });
    expect((await syncWithSupabase()).status).toBe('success');
    expect(sharedCloudBackend.tables.accounts.get('uid-alice::gotyme')?.balance).toBe(
      8800
    );

    // Step 5: Alice unshares GoTyme -> Bob's next sync prunes the revoked shared card cleanly
    const aliceAcc = sharedCloudBackend.tables.accounts.get('uid-alice::gotyme')!;
    sharedCloudBackend.tables.accounts.set('uid-alice::gotyme', {
      ...aliceAcc,
      isShared: false,
    });
    expect((await syncWithSupabase()).status).toBe('success');
    expect(await db.accounts.get('uid-alice::gotyme')).toBeUndefined();
  });

  test('unifies saved Household display name across header UI, actor identity, and LedgerFeed without Captain drift', async () => {
    await seedMinimalAccounts();
    await db.accounts.update('gotyme', { balance: PRESET_ACCOUNTS[0].defaultSpendableBalance });
    await savePartnerProfile({
      userName: 'Noah',
      userEmail: 'captain_alias@example.com',
      partnerName: 'Sam',
    });

    const actor = await resolveActiveActorIdentity();
    expect(actor).toEqual({ name: 'Noah', email: 'captain_alias@example.com' });

    await recordTransaction({
      id: 'tx-noah-own',
      amount: 250,
      currency: 'PHP',
      type: 'expense',
      category: 'Food',
      sourceAccountId: 'gotyme',
      note: 'Matcha',
    });

    render(createElement(App));

    expect(await screen.findByText('Noah')).toBeTruthy();
    expect(screen.queryByText('Captain')).toBeNull();

    const badge = await screen.findByText('by Noah');
    expect(badge.className).not.toContain('bg-sky-500/15');
  });
});
