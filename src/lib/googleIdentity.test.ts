import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import {generateGoogleNoncePair} from './googleIdentity';
import {generateGoogleNonce} from './googleNonce';

test('generateGoogleNonce builds a random raw nonce and matching SHA-256 hex digest', async () => {
  const first = await generateGoogleNonce();
  const second = await generateGoogleNoncePair();

  assert.match(first.rawNonce, /^[a-f0-9]{64}$/);
  assert.match(second.rawNonce, /^[a-f0-9]{64}$/);
  assert.notEqual(first.rawNonce, second.rawNonce);

  assert.ok(first.hashedNonce, 'Expected hashedNonce in WebCrypto environment');
  const expectedHash = crypto.createHash('sha256').update(first.rawNonce).digest('hex');
  assert.equal(first.hashedNonce, expectedHash);
});
