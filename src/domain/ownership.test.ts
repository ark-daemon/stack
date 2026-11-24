import { describe, expect, test } from 'vitest';
import {
  deriveDisplayName,
  parseInviteSearchParam,
  stripOAuthCallbackSearchParams,
  buildPartnerInviteUrl,
} from './authUrl';
import {
  formatTransactionsCsv,
  parseBackupJson,
  serializeBackupJson,
} from './backupCodec';
import {
  getBaseAccountId,
  isPartnerOwned,
  parseLegacyOwnerId,
  toLocalId,
  toRemoteId,
  withNormalizedOwnerId,
} from './ownership';

describe('ownership & namespacing rules', () => {
  test('prefers explicit ownerId over string prefix and falls back safely for legacy :: IDs', () => {
    expect(isPartnerOwned({ id: 'gotyme', ownerId: 'partner-uid' }, 'my-uid')).toBe(true);
    expect(isPartnerOwned({ id: 'partner-uid::gotyme', ownerId: 'my-uid' }, 'my-uid')).toBe(
      false
    );
    expect(isPartnerOwned({ id: 'gotyme', ownerId: 'my-uid' }, 'my-uid')).toBe(false);
    expect(isPartnerOwned({ id: 'gotyme', ownerId: 'my-uid' })).toBe(false);
    expect(isPartnerOwned({ id: 'partner-uid::gotyme' })).toBe(true);
    expect(isPartnerOwned({ id: 'my-uid::gotyme' }, 'my-uid')).toBe(false);
    expect(isPartnerOwned({ id: 'gotyme' })).toBe(false);
    expect(isPartnerOwned(undefined)).toBe(false);
  });

  test('strips and applies remote ID namespacing without altering base IDs for partners', () => {
    expect(toRemoteId('gotyme', 'u1')).toBe('u1::gotyme');
    expect(toRemoteId('u2::gotyme', 'u1')).toBe('u2::gotyme');
    expect(toLocalId('u1::gotyme', 'u1')).toBe('gotyme');
    expect(toLocalId('u2::gotyme', 'u1')).toBe('u2::gotyme');
    expect(getBaseAccountId('u2::gotyme')).toBe('gotyme');
    expect(getBaseAccountId('gotyme')).toBe('gotyme');
    expect(parseLegacyOwnerId('u2::gotyme')).toBe('u2');
    expect(parseLegacyOwnerId('gotyme')).toBeUndefined();

    expect(withNormalizedOwnerId({ id: 'u2::acc' }, 'u1').ownerId).toBe('u2');
    expect(withNormalizedOwnerId({ id: 'acc' }, 'u1').ownerId).toBe('u1');
    expect(withNormalizedOwnerId({ id: 'acc', ownerId: 'u3' }, 'u1').ownerId).toBe('u3');
  });
});

describe('Household display name & auth URL helpers', () => {
  test('unifies display name precedence: saved custom name > metadata > email prefix > You (never Captain)', () => {
    expect(
      deriveDisplayName({
        savedName: 'Noah',
        metadataName: 'Ignatius Smith',
        email: 'other@example.com',
      })
    ).toBe('Noah');
    expect(
      deriveDisplayName({
        savedName: 'You',
        metadataName: 'Maria Reyes',
        email: 'mreyes@example.com',
      })
    ).toBe('Maria');
    expect(deriveDisplayName({ savedName: 'You', email: 'alex@example.com' })).toBe('Alex');
    expect(deriveDisplayName({ savedName: 'You' })).toBe('You');
    expect(deriveDisplayName({})).toBe('You');
  });

  test('extracts partner invite param and strips OAuth callback params cleanly', () => {
    const invite = parseInviteSearchParam('?partner=Sam@Example.com&tab=shared');
    expect(invite.partnerEmail).toBe('sam@example.com');
    expect(invite.cleanedSearch).toBe('?tab=shared');

    const oauth = stripOAuthCallbackSearchParams('?code=abc123&state=xyz&view=home');
    expect(oauth.changed).toBe(true);
    expect(oauth.cleanedSearch).toBe('?view=home');

    expect(buildPartnerInviteUrl('https://stakd.pages.dev/', 'NoAh@test.ph')).toBe(
      'https://stakd.pages.dev/?partner=noah%40test.ph'
    );
  });
});

describe('Backup Snapshot codec & CSV escaping', () => {
  test('round-trips JSON snapshots while normalizing legacy :: IDs and rejecting invalid JSON', () => {
    const { json, filename } = serializeBackupJson(
      {
        accounts: [
          {
            id: 'gotyme',
            name: 'GoTyme Bank',
            type: 'bank',
            balance: 1500,
            currency: 'PHP',
            gradient: 'from-a to-b',
          },
          {
            id: 'partner-2::shared-maya',
            name: 'Shared Maya',
            type: 'wallet',
            balance: 800,
            currency: 'PHP',
            gradient: 'from-a to-b',
            isShared: true,
          },
        ],
        transactions: [
          {
            id: 'partner-2::tx-1',
            amount: 200,
            currency: 'PHP',
            type: 'expense',
            category: 'Food',
            sourceAccountId: 'partner-2::shared-maya',
            date: '2026-11-17T08:00:00.000Z',
          },
        ],
        budgets: [],
        recurring: [],
        cryptoHoldings: [],
        stockHoldings: [],
        loans: [],
      },
      new Date('2026-11-18T00:00:00.000Z')
    );

    expect(filename).toBe('stakd_backup_2026-11-18.json');

    const parsed = parseBackupJson(json, 'user-1');
    expect(parsed.accounts[0].ownerId).toBe('user-1');
    expect(parsed.accounts[1].ownerId).toBe('partner-2');
    expect(parsed.transactions[0].ownerId).toBe('partner-2');

    expect(() => parseBackupJson('{"version":3}')).toThrow(/Invalid backup file format/i);
  });

  test('escapes commas and double quotes in transaction CSV exports', () => {
    const { csv, filename } = formatTransactionsCsv(
      [
        {
          id: 'tx-1',
          amount: 125.5,
          currency: 'PHP',
          type: 'expense',
          category: 'Food',
          sourceAccountId: 'gotyme',
          date: '2026-11-18T00:00:00.000Z',
          note: 'Lunch, "Jollibee" treat',
        },
      ],
      [
        {
          id: 'gotyme',
          name: 'GoTyme Bank',
          type: 'bank',
          balance: 1000,
          currency: 'PHP',
          gradient: 'g',
        },
      ]
    );

    expect(filename).toBe('stakd_transactions_export.csv');
    expect(csv).toContain('"Lunch, ""Jollibee"" treat"');
    expect(csv).toContain('GoTyme Bank');
  });
});
