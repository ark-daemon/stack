import { describe, expect, test } from 'vitest';
import type { Account } from '../db';
import {
  buildPartnerSharedBalancePatches,
  evaluatePartnerLinkRows,
  findStalePartnerIds,
  mapPulledCloudSnapshot,
  reconcileOwnAccountBalances,
  sanitizeAccountForPush,
  sanitizeTransactionForPush,
} from './syncCore';

describe('syncCore pure reconciliation & mutual linking', () => {
  test('confirms mutual partner links and detects one-sided incoming invites', () => {
    const rows = [
      {
        user_id: 'alice',
        user_email: 'Alice@Example.com',
        partner_email: 'bob@example.com',
        display_name: 'Alice',
      },
      {
        user_id: 'bob',
        user_email: 'bob@example.com',
        partner_email: 'alice@example.com',
        display_name: 'Bob',
      },
    ];

    expect(
      evaluatePartnerLinkRows(rows, {
        userId: 'alice',
        userEmail: 'alice@example.com',
        partnerEmail: 'bob@example.com',
      })
    ).toEqual({
      partnerConfirmed: true,
      incomingInvite: null,
      confirmedPartnerName: 'Bob',
    });

    expect(
      evaluatePartnerLinkRows(rows, {
        userId: 'alice',
        userEmail: 'alice@example.com',
        partnerEmail: '',
      })
    ).toEqual({
      partnerConfirmed: false,
      incomingInvite: {
        email: 'bob@example.com',
        displayName: 'Bob',
      },
    });
  });

  test('reconciles own balances with remote updates + local delta without clobbering concurrent writes', () => {
    const ownAccounts: Account[] = [
      {
        id: 'gotyme',
        name: 'GoTyme',
        type: 'bank',
        balance: 900, // user spent 100 locally since lastSynced 1000
        currency: 'PHP',
        gradient: 'g',
      },
      {
        id: 'maya',
        name: 'Maya',
        type: 'wallet',
        balance: 0, // brand new second device
        currency: 'PHP',
        gradient: 'g',
      },
    ];

    const remoteMap = new Map<string, Record<string, unknown>>([
      ['u1::gotyme', { id: 'u1::gotyme', balance: 850 }], // partner spent 150 concurrently
      ['u1::maya', { id: 'u1::maya', balance: 2500 }],
    ]);

    const reconciled = reconcileOwnAccountBalances(
      ownAccounts,
      remoteMap,
      { gotyme: 1000 },
      'u1'
    );

    expect(reconciled.find((a) => a.id === 'gotyme')?.balance).toBe(750);
    expect(reconciled.find((a) => a.id === 'maya')?.balance).toBe(2500);
  });

  test('computes partner shared balance patches and filters out non-owned IDs cleanly', () => {
    const localAccounts: Account[] = [
      {
        id: 'gotyme',
        ownerId: 'u1',
        name: 'My GoTyme',
        type: 'bank',
        balance: 1000,
        currency: 'PHP',
        gradient: 'g',
      },
      {
        id: 'u2::joint',
        ownerId: 'u2',
        name: 'Partner Joint',
        type: 'bank',
        balance: 1800, // -200 delta locally
        currency: 'PHP',
        gradient: 'g',
        isShared: true,
      },
    ];

    const remoteMap = new Map<string, Record<string, unknown>>([
      ['u2::joint', { id: 'u2::joint', balance: 1950, isShared: true }],
    ]);

    const patches = buildPartnerSharedBalancePatches(
      localAccounts,
      remoteMap,
      { 'u2::joint': 2000 },
      'u1'
    );

    expect(patches).toEqual([{ id: 'u2::joint', balance: 1750 }]);
  });

  test('serializes push rows respecting remote schema and maps pulled snapshot back to explicit ownerId', () => {
    const pushedAcc = sanitizeAccountForPush(
      {
        id: 'gotyme',
        name: 'GoTyme',
        type: 'bank',
        balance: 1200,
        currency: 'PHP',
        gradient: 'g',
        parentAccountId: 'parent-1',
      },
      'u1',
      'u1@test.com'
    );
    expect(pushedAcc.id).toBe('u1::gotyme');
    expect(pushedAcc.owner_id).toBe('u1');
    expect(pushedAcc.ownerId).toBe('u1');
    expect(pushedAcc.parentAccountId).toBe('u1::parent-1');

    const pushedTx = sanitizeTransactionForPush(
      {
        id: 'tx-1',
        amount: 250,
        currency: 'PHP',
        type: 'expense',
        category: 'Food',
        sourceAccountId: 'u2::joint',
        date: '2026-11-18T00:00:00.000Z',
        ownerId: 'u1',
      },
      'u1'
    );
    expect(pushedTx.id).toBe('u1::tx-1');
    expect(pushedTx.sourceAccountId).toBe('u2::joint');
    expect('ownerId' in pushedTx).toBe(false);

    const mapped = mapPulledCloudSnapshot(
      {
        accounts: [
          {
            id: 'u1::gotyme',
            owner_id: 'u1',
            name: 'GoTyme',
            type: 'bank',
            balance: 1200,
            currency: 'PHP',
          },
          {
            id: 'u2::joint',
            owner_id: 'u2',
            name: 'Partner Joint',
            type: 'bank',
            balance: 500,
            currency: 'PHP',
            isShared: true,
          },
        ],
        transactions: [
          {
            id: 'u2::tx-p',
            owner_id: 'u2',
            amount: 50,
            currency: 'PHP',
            type: 'expense',
            category: 'Food',
            sourceAccountId: 'u2::joint',
            date: '2026-11-18T00:00:00.000Z',
          },
        ],
        budgets: [
          { id: 'u1::b1', owner_id: 'u1', category: 'Food', limitAmount: 5000, period: 'monthly' },
          { id: 'u2::b2', owner_id: 'u2', category: 'Secret', limitAmount: 9000, period: 'monthly' },
        ],
        recurring: [],
        cryptoHoldings: [],
        stockHoldings: [],
        loans: [],
      },
      'u1'
    );

    expect(mapped.accounts.map((a) => [a.id, a.ownerId])).toEqual([
      ['gotyme', 'u1'],
      ['u2::joint', 'u2'],
    ]);
    expect(mapped.transactions[0].ownerId).toBe('u2');
    expect(mapped.budgets.map((b) => b.id)).toEqual(['b1']);

    const stale = findStalePartnerIds(
      mapped.accounts,
      new Set(['gotyme']),
      'u1'
    );
    expect(stale).toEqual(['u2::joint']);
  });
});
