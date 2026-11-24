import { beforeEach, describe, expect, test, vi } from 'vitest';
import type { Account } from '../db';
import { executeQuickEntry, ingestQuickEntry, previewQuickEntry } from '../domain/quickEntry';
import {
  parseWithGemini,
  parseWithRegex,
  scanReceiptWithGemini,
} from './parser';

const SAMPLE_ACCOUNTS: Account[] = [
  {
    id: 'gotyme',
    name: 'GoTyme Bank',
    type: 'bank',
    balance: 24500,
    currency: 'PHP',
    gradient: '',
  },
  {
    id: 'gcash',
    name: 'GCash',
    type: 'wallet',
    balance: 6420,
    currency: 'PHP',
    gradient: '',
  },
  {
    id: 'bpi',
    name: 'BPI',
    type: 'bank',
    balance: 68200,
    currency: 'PHP',
    gradient: '',
  },
  {
    id: 'crypto',
    name: 'Crypto Portfolio',
    type: 'crypto',
    balance: 2745.5,
    currency: 'USDT',
    gradient: '',
  },
];

describe('Quick Entry regex parser', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  test('parses expenses with k suffix, hashtags, and account matching', () => {
    const res = parseWithRegex('1.5k groceries gotyme #home', SAMPLE_ACCOUNTS);
    expect(res).not.toBeNull();
    expect(res?.type).toBe('expense');
    expect(res?.amount).toBe(1500);
    expect(res?.sourceAccountId).toBe('gotyme');
    expect(res?.category).toBe('Food & Dining');
    expect(res?.tags).toEqual(['home']);
  });

  test('parses + prefix and income keywords cleanly', () => {
    const res = parseWithRegex('+42.5k salary bpi', SAMPLE_ACCOUNTS);
    expect(res?.type).toBe('income');
    expect(res?.amount).toBe(42500);
    expect(res?.sourceAccountId).toBe('bpi');
    expect(res?.category).toBe('Salary');
  });

  test('parses explicit same-currency transfers', () => {
    const res = parseWithRegex('transfer 1000 bpi to gotyme', SAMPLE_ACCOUNTS);
    expect(res?.type).toBe('transfer');
    expect(res?.amount).toBe(1000);
    expect(res?.sourceAccountId).toBe('bpi');
    expect(res?.targetAccountId).toBe('gotyme');
  });

  test('does not let short pronouns steal account via substring ("me" inside GoTyme)', () => {
    const res = parseWithRegex('150 coffee for me', SAMPLE_ACCOUNTS);
    expect(res).not.toBeNull();
    expect(res?.sourceAccountId).toBe('gcash');
    expect(res?.category).toBe('Food & Dining');
    expect(res?.note).toBe('Coffee for me');
  });

  test('matches category keywords on word boundaries without substring false positives', () => {
    expect(parseWithRegex('250 subway lunch', SAMPLE_ACCOUNTS)?.category).toBe(
      'Food & Dining'
    );
    expect(parseWithRegex('500 smile dental', SAMPLE_ACCOUNTS)?.category).toBe(
      'Health'
    );
    expect(parseWithRegex('500 car seatbelt', SAMPLE_ACCOUNTS)?.category).toBe(
      'Transportation'
    );
    expect(parseWithRegex('500 paypal shopee', SAMPLE_ACCOUNTS)?.category).toBe(
      'Shopping'
    );
  });

  test('converts foreign currency symbols in explicit transfer phrases', () => {
    const res = parseWithRegex('transfer $100 bpi to gotyme', SAMPLE_ACCOUNTS, 58);
    expect(res).not.toBeNull();
    expect(res?.type).toBe('transfer');
    expect(res?.amount).toBe(5800);
    expect(res?.foreignCurrency).toBe('USD');
    expect(res?.foreignAmount).toBe(100);
  });

  test('previewQuickEntry ignores whitespace and offline ingest returns null on non-numeric input', async () => {
    expect(previewQuickEntry('   ', SAMPLE_ACCOUNTS)).toBeNull();
    expect(
      await ingestQuickEntry('bought dinner earlier', SAMPLE_ACCOUNTS, {
        aiParsingEnabled: false,
      })
    ).toBeNull();
  });

  test('executeQuickEntry persists transaction to db via preview + recordTransaction', async () => {
    const { db } = await import('../db');
    await db.delete();
    await db.open();
    await db.accounts.bulkPut(SAMPLE_ACCOUNTS);

    const outcome = await executeQuickEntry('340 grab gotyme', SAMPLE_ACCOUNTS);
    expect(outcome).not.toBeNull();
    expect(outcome?.transaction.amount).toBe(340);
    expect((await db.accounts.get('gotyme'))?.balance).toBe(24160);
  });
});

describe('Gemini AI parser security and active model', () => {
  test('parseWithGemini uses gemini-2.5-flash and passes API key in x-goog-api-key header', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    amount: 450,
                    type: 'expense',
                    category: 'Food & Dining',
                    sourceAccount: 'gcash',
                    targetAccount: null,
                    note: 'Ramen',
                    date: null,
                    tags: ['dinner'],
                  }),
                },
              ],
            },
          },
        ],
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const res = await parseWithGemini('ate ramen four fifty', SAMPLE_ACCOUNTS, 'AIza-secret-test');
    expect(res?.parsedBy).toBe('gemini');
    expect(res?.amount).toBe(450);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toContain('/models/gemini-2.5-flash:generateContent');
    expect(url).not.toContain('key=');
    expect(new Headers(init.headers).get('x-goog-api-key')).toBe('AIza-secret-test');
  });

  test('scanReceiptWithGemini uses gemini-2.5-flash and passes API key in x-goog-api-key header', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    amount: 999,
                    category: 'Shopping',
                    sourceAccount: 'gotyme',
                    note: 'Uniqlo',
                    date: '2026-11-15',
                  }),
                },
              ],
            },
          },
        ],
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const res = await scanReceiptWithGemini(
      'ZmFrZV9pbWFnZQ==',
      'image/png',
      SAMPLE_ACCOUNTS,
      'AIza-receipt-key'
    );
    expect(res?.amount).toBe(999);
    expect(res?.sourceAccountId).toBe('gotyme');

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toContain('/models/gemini-2.5-flash:generateContent');
    expect(url).not.toContain('key=');
    expect(new Headers(init.headers).get('x-goog-api-key')).toBe('AIza-receipt-key');
  });
});
