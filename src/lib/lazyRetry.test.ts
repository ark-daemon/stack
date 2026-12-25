import assert from 'node:assert/strict';
import test from 'node:test';
import {isChunkLoadError, shouldAttemptChunkReload} from './lazyRetry';

test('isChunkLoadError matches WebKit, Chromium, Firefox, CSS preload, and ChunkLoadError', () => {
  assert.equal(isChunkLoadError(new TypeError('Importing a module script failed.')), true);
  assert.equal(
    isChunkLoadError(new TypeError('Failed to fetch dynamically imported module: https://app/assets/x.js')),
    true
  );
  assert.equal(isChunkLoadError(new Error('error loading dynamically imported module')), true);
  assert.equal(isChunkLoadError(new Error('Unable to preload CSS for /assets/x.css')), true);
  const webpackErr = new Error('Loading chunk 42 failed.');
  webpackErr.name = 'ChunkLoadError';
  assert.equal(isChunkLoadError(webpackErr), true);
});

test('isChunkLoadError ignores unrelated runtime errors', () => {
  assert.equal(isChunkLoadError(null), false);
  assert.equal(isChunkLoadError(undefined), false);
  assert.equal(isChunkLoadError(new Error('Cannot read properties of undefined')), false);
  assert.equal(isChunkLoadError(new TypeError('Failed to fetch')), false);
});

test('shouldAttemptChunkReload enforces single-shot cooldown unless forced', () => {
  const map = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
  };

  assert.equal(shouldAttemptChunkReload(mockStorage, 10_000, false), true);
  mockStorage.setItem('stakd_chunk_reload_at', '10000');

  // Inside 15s cooldown: auto-reload must be skipped to prevent reload loops
  assert.equal(shouldAttemptChunkReload(mockStorage, 15_000, false), false);
  assert.equal(shouldAttemptChunkReload(mockStorage, 24_999, false), false);

  // Forced manual reload always bypasses cooldown
  assert.equal(shouldAttemptChunkReload(mockStorage, 12_000, true), true);

  // Past 15s cooldown: eligible again
  assert.equal(shouldAttemptChunkReload(mockStorage, 25_001, false), true);

  // Null storage: auto-reload skips safely, forced still runs
  assert.equal(shouldAttemptChunkReload(null, 30_000, false), false);
  assert.equal(shouldAttemptChunkReload(null, 30_000, true), true);
});
