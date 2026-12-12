import assert from 'node:assert/strict';
import test from 'node:test';
import bcrypt from 'bcryptjs';
import { hashPassword, isArgon2idHash, verifyPasswordHash } from './password-hasher';

test('new passwords use Argon2id and verify correctly', async () => {
  const hash = await hashPassword('a-strong-password-for-testing');

  assert.equal(isArgon2idHash(hash), true);
  assert.match(hash, /^\$argon2id\$/);
  assert.equal(await verifyPasswordHash('a-strong-password-for-testing', hash), true);
  assert.equal(await verifyPasswordHash('a-different-password', hash), false);
});

test('legacy bcrypt password hashes remain verifiable for migration', async () => {
  const hash = await bcrypt.hash('legacy-test-password', 4);

  assert.equal(isArgon2idHash(hash), false);
  assert.equal(await verifyPasswordHash('legacy-test-password', hash), true);
  assert.equal(await verifyPasswordHash('incorrect-password', hash), false);
  assert.equal(await verifyPasswordHash('anything', 'plaintext-is-not-a-hash'), false);
});
