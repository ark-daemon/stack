import test from 'node:test';
import assert from 'node:assert/strict';
import {
  coalesceOutboxQueue,
  enqueueOutboxMutation,
  flushOfflineOutbox,
  getPendingOutboxCount,
  isRetryableNetworkError,
  resetOutboxForTesting,
  type OutboxMutation,
} from './offlineOutbox';

test('coalesceOutboxQueue merges set + update into single set with newest timestamp', () => {
  const first: OutboxMutation = {
    id: '1',
    path: 'users/u1/transactions/tx1',
    op: 'set',
    data: {amount: 100, note: 'coffee'},
    updatedAt: '2026-12-24T10:00:00.000Z',
    createdAt: 1000,
    attempts: 0,
  };
  const second: OutboxMutation = {
    id: '2',
    path: 'users/u1/transactions/tx1',
    op: 'update',
    data: {note: 'iced latte'},
    updatedAt: '2026-12-24T10:01:00.000Z',
    createdAt: 2000,
    attempts: 0,
  };
  const result = coalesceOutboxQueue([first], second);
  assert.equal(result.length, 1);
  assert.equal(result[0].op, 'set');
  assert.deepEqual(result[0].data, {amount: 100, note: 'iced latte'});
  assert.equal(result[0].updatedAt, '2026-12-24T10:01:00.000Z');
});

test('coalesceOutboxQueue ensures deletes win over prior edits', () => {
  const edit: OutboxMutation = {
    id: '1',
    path: 'users/u1/accounts/a1',
    op: 'update',
    data: {balance: 500},
    updatedAt: '2026-12-24T10:00:00.000Z',
    createdAt: 1000,
    attempts: 0,
  };
  const del: OutboxMutation = {
    id: '2',
    path: 'users/u1/accounts/a1',
    op: 'delete',
    updatedAt: '2026-12-24T10:00:05.000Z',
    createdAt: 1500,
    attempts: 0,
  };
  const result = coalesceOutboxQueue([edit], del);
  assert.equal(result.length, 1);
  assert.equal(result[0].op, 'delete');
});

test('coalesceOutboxQueue preserves distinct paths in order', () => {
  const a: OutboxMutation = {
    id: '1',
    path: 'users/u1/transactions/tx1',
    op: 'set',
    data: {amount: 100},
    updatedAt: '2026-12-24T10:00:00.000Z',
    createdAt: 1000,
    attempts: 0,
  };
  const b: OutboxMutation = {
    id: '2',
    path: 'users/u1/transactions/tx2',
    op: 'set',
    data: {amount: 200},
    updatedAt: '2026-12-24T10:00:01.000Z',
    createdAt: 1001,
    attempts: 0,
  };
  const result = coalesceOutboxQueue([a], b);
  assert.equal(result.length, 2);
  assert.equal(result[0].path, 'users/u1/transactions/tx1');
  assert.equal(result[1].path, 'users/u1/transactions/tx2');
});

test('isRetryableNetworkError distinguishes transient network failures from RLS/schema errors', () => {
  assert.equal(isRetryableNetworkError(new TypeError('Failed to fetch')), true);
  assert.equal(isRetryableNetworkError(new TypeError('Load failed')), true);
  assert.equal(isRetryableNetworkError({status: 503, message: 'Service Unavailable'}), true);
  assert.equal(isRetryableNetworkError({status: 429, message: 'Too Many Requests'}), true);
  assert.equal(isRetryableNetworkError({code: '42501', message: 'permission denied'}), false);
  assert.equal(isRetryableNetworkError({code: '22P02', message: 'invalid input syntax'}), false);
  assert.equal(isRetryableNetworkError({status: 400, message: 'Bad request'}), false);
});

test('flushOfflineOutbox delivers queued mutations once and retains retryable failures', async () => {
  resetOutboxForTesting();
  enqueueOutboxMutation({
    path: 'users/u1/transactions/ok',
    op: 'set',
    data: {amount: 180},
  });
  enqueueOutboxMutation({
    path: 'users/u1/transactions/retry',
    op: 'set',
    data: {amount: 420},
  });
  assert.equal(getPendingOutboxCount(), 2);

  const delivered: string[] = [];
  const res = await flushOfflineOutbox(async (mutation) => {
    if (mutation.path.endsWith('/retry')) {
      throw new TypeError('Failed to fetch');
    }
    delivered.push(mutation.path);
  });

  assert.deepEqual(delivered, ['users/u1/transactions/ok']);
  assert.equal(res.flushed, 1);
  assert.equal(res.remaining, 1);
  assert.equal(getPendingOutboxCount(), 1);
  resetOutboxForTesting();
});
