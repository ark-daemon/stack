import test from 'node:test';
import assert from 'node:assert/strict';
import {
  RECEIPT_HARD_LIMIT_BYTES,
  RECEIPT_MAX_EDGE_FALLBACK,
  RECEIPT_MAX_EDGE_PRIMARY,
  RECEIPT_QUALITY_FALLBACK,
  RECEIPT_QUALITY_PRIMARY,
  ReceiptCompressionError,
  buildReceiptStoragePath,
  compressReceiptWithEncoder,
  computeReceiptStorageSummary,
  computeScaledDimensions,
  findReceiptsOlderThanOneYear,
  formatReceiptBytes,
  stripReceiptMetadata,
  type ReceiptEncodeAttempt,
} from '../receiptImage';
import {
  RECENTLY_DELETED_TTL_MS,
  pruneExpiredTombstonesWithExpired,
  stampSoftDelete,
  stripDeletedTombstone,
} from '../recentlyDeleted';
import type {Transaction} from '../../types/finance';

function makeMockBlob(size: number, type: string): Blob {
  return new Blob([new Uint8Array(size)], {type});
}

function makeTx(overrides: Partial<Transaction> = {}): Transaction {
  return {
    id: 'tx_1',
    ownerId: 'u1',
    type: 'expense',
    amount: 420.5,
    currency: 'PHP',
    categoryId: 'cat_food',
    categoryName: 'Food',
    merchant: 'S&R Shopping',
    note: 'Weekly groceries',
    date: '2026-12-18',
    monthKey: '2026-12',
    accountId: 'acc_1',
    accountName: 'BPI',
    receiptPath: 'personal/u1/tx_1.webp',
    receiptBytes: 94_208,
    receiptMime: 'image/webp',
    ...overrides,
  };
}

test('computeScaledDimensions caps longest edge without upscaling small images', () => {
  assert.deepEqual(computeScaledDimensions(4000, 3000, 1280), {width: 1280, height: 960});
  assert.deepEqual(computeScaledDimensions(1500, 3000, 1280), {width: 640, height: 1280});
  assert.deepEqual(computeScaledDimensions(800, 600, 1280), {width: 800, height: 600});
});

test('compressReceiptWithEncoder accepts WebP on first pass when <= 250 KB', async () => {
  const attempts: ReceiptEncodeAttempt[] = [];
  const res = await compressReceiptWithEncoder(3024, 4032, async (attempt) => {
    attempts.push(attempt);
    return {
      blob: makeMockBlob(92_000, 'image/webp'),
      type: 'image/webp',
      size: 92_000,
    };
  });

  assert.equal(attempts.length, 1);
  assert.equal(attempts[0].mime, 'image/webp');
  assert.equal(attempts[0].quality, RECEIPT_QUALITY_PRIMARY);
  assert.equal(attempts[0].height, RECEIPT_MAX_EDGE_PRIMARY);
  assert.equal(res.mime, 'image/webp');
  assert.equal(res.ext, 'webp');
  assert.equal(res.bytes, 92_000);
});

test('Safari PNG-fallback guard re-encodes as JPEG @ 0.72 and never stores raw PNG', async () => {
  const attempts: ReceiptEncodeAttempt[] = [];
  const res = await compressReceiptWithEncoder(2400, 1800, async (attempt) => {
    attempts.push(attempt);
    if (attempt.mime === 'image/webp') {
      // Simulate iOS Safari silently returning uncompressed PNG when asked for WebP
      return {
        blob: makeMockBlob(480_000, 'image/png'),
        type: 'image/png',
        size: 480_000,
      };
    }
    return {
      blob: makeMockBlob(118_000, 'image/jpeg'),
      type: 'image/jpeg',
      size: 118_000,
    };
  });

  assert.equal(attempts.length, 2);
  assert.equal(attempts[0].mime, 'image/webp');
  assert.equal(attempts[1].mime, 'image/jpeg');
  assert.equal(attempts[1].quality, RECEIPT_QUALITY_PRIMARY);
  assert.equal(res.mime, 'image/jpeg');
  assert.equal(res.ext, 'jpg');
  assert.equal(res.bytes, 118_000);
});

test('Automatic second pass runs at 1080px / 0.55 when first pass exceeds 250 KB', async () => {
  const attempts: ReceiptEncodeAttempt[] = [];
  const res = await compressReceiptWithEncoder(3200, 2400, async (attempt) => {
    attempts.push(attempt);
    if (attempt.quality === RECEIPT_QUALITY_PRIMARY) {
      return {
        blob: makeMockBlob(320_000, 'image/webp'),
        type: 'image/webp',
        size: 320_000,
      };
    }
    return {
      blob: makeMockBlob(185_000, 'image/webp'),
      type: 'image/webp',
      size: 185_000,
    };
  });

  assert.equal(attempts.length, 2);
  assert.equal(attempts[1].width, RECEIPT_MAX_EDGE_FALLBACK);
  assert.equal(attempts[1].quality, RECEIPT_QUALITY_FALLBACK);
  assert.equal(res.bytes, 185_000);
  assert.equal(res.width, RECEIPT_MAX_EDGE_FALLBACK);
});

test('Rejects cleanly with TOO_LARGE when photo still exceeds 500 KB after second pass', async () => {
  await assert.rejects(
    async () => {
      await compressReceiptWithEncoder(4000, 3000, async () => ({
        blob: makeMockBlob(RECEIPT_HARD_LIMIT_BYTES + 10_000, 'image/webp'),
        type: 'image/webp',
        size: RECEIPT_HARD_LIMIT_BYTES + 10_000,
      }));
    },
    (err: unknown) => {
      assert(err instanceof ReceiptCompressionError);
      assert.equal(err.code, 'TOO_LARGE');
      assert.match(err.message, /500 KB/i);
      return true;
    }
  );
});

test('Storage path builder scopes personal vs shared receipts cleanly', () => {
  assert.equal(
    buildReceiptStoragePath({scope: 'mine', userId: 'user_abc', txId: 'tx_123', ext: 'webp'}),
    'personal/user_abc/tx_123.webp'
  );
  assert.equal(
    buildReceiptStoragePath({
      scope: 'together',
      userId: 'user_abc',
      spaceId: 'space_home',
      txId: 'tx_123',
      ext: 'jpg',
    }),
    'shared/space_home/tx_123.jpg'
  );
});

test('Receipt lifecycle: soft-delete preserves photo on restore; 30-day prune collects orphan paths', () => {
  const tx = makeTx();
  const nowMs = Date.parse('2026-12-18T00:00:00Z');
  const softDeleted = stampSoftDelete(tx, '2026-12-18T00:00:00Z');
  assert.equal(softDeleted.receiptPath, tx.receiptPath);

  const restored = stripDeletedTombstone(softDeleted);
  assert.equal(restored.receiptPath, tx.receiptPath);
  assert.equal(restored.receiptBytes, tx.receiptBytes);
  assert.equal(restored.deletedAt, undefined);

  const expiredTx = makeTx({
    id: 'tx_expired',
    receiptPath: 'personal/u1/tx_expired.jpg',
    deletedAt: new Date(nowMs - RECENTLY_DELETED_TTL_MS - 1000).toISOString(),
  });
  const activeTrashTx = makeTx({
    id: 'tx_recent',
    receiptPath: 'personal/u1/tx_recent.webp',
    deletedAt: new Date(nowMs - 3 * 86_400_000).toISOString(),
  });

  const pruned = pruneExpiredTombstonesWithExpired([expiredTx, activeTrashTx], nowMs);
  assert.deepEqual(pruned.kept.map((t) => t.id), ['tx_recent']);
  assert.deepEqual(pruned.expiredReceiptPaths, ['personal/u1/tx_expired.jpg']);
});

test('Settings storage meter & 1-year cleanup preserve transaction amounts while stripping old photos', () => {
  const nowMs = Date.parse('2026-12-18T00:00:00Z');
  const oldTx = makeTx({
    id: 'tx_old',
    date: '2025-10-01',
    amount: 1250.75,
    receiptPath: 'personal/u1/tx_old.jpg',
    receiptBytes: 120_000,
  });
  const recentTx = makeTx({
    id: 'tx_new',
    date: '2026-12-10',
    amount: 345.0,
    receiptPath: 'personal/u1/tx_new.webp',
    receiptBytes: 80_000,
  });

  const summary = computeReceiptStorageSummary([oldTx, recentTx], [], nowMs);
  assert.equal(summary.count, 2);
  assert.equal(summary.totalBytes, 200_000);
  assert.equal(summary.olderThanOneYearCount, 1);
  assert.equal(summary.olderThanOneYearBytes, 120_000);
  assert.equal(formatReceiptBytes(94_208), '92 KB');
  assert.equal(formatReceiptBytes(1_153_433), '1.1 MB');

  const cleanup = findReceiptsOlderThanOneYear([oldTx, recentTx], nowMs);
  assert.deepEqual(cleanup.affectedIds, ['tx_old']);
  assert.deepEqual(cleanup.pathsToDelete, ['personal/u1/tx_old.jpg']);
  assert.equal(cleanup.freedBytes, 120_000);

  const stripped = stripReceiptMetadata(oldTx);
  assert.equal(stripped.amount, 1250.75);
  assert.equal(stripped.receiptPath, undefined);
  assert.equal(stripped.receiptBytes, undefined);
  assert.equal(stripped.receiptMime, undefined);
});
