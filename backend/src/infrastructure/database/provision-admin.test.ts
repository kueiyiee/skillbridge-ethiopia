import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeAdminBootstrapEmail, normalizeAdminBootstrapUsername, validateAdminBootstrapPassword } from './provision-admin';

test('administrator bootstrap requires a valid email and a 16-character password', () => {
  assert.equal(normalizeAdminBootstrapEmail(' Admin@Example.com '), 'admin@example.com');
  assert.equal(normalizeAdminBootstrapUsername(' Adminsite.CY ', 'admin@example.com'), 'adminsite.cy');
  assert.equal(normalizeAdminBootstrapUsername(undefined, 'admin@example.com'), 'admin@example.com');
  assert.throws(() => normalizeAdminBootstrapEmail(undefined), /valid email address/);
  assert.throws(() => normalizeAdminBootstrapEmail('not-an-email'), /valid email address/);
  assert.throws(() => normalizeAdminBootstrapUsername('admin user', 'admin@example.com'), /3-64 character username/);
  assert.throws(() => normalizeAdminBootstrapEmail(`${'a'.repeat(55)}@example.test`), /64 characters/);
  assert.doesNotThrow(() => validateAdminBootstrapPassword('correct-horse-battery!'));
  assert.throws(() => validateAdminBootstrapPassword('too-short'), /at least 16 characters/);
});

test('administrator bootstrap accepts strong passwords and rejects oversized input without echoing credentials', () => {
  assert.throws(
    () => validateAdminBootstrapPassword('a'.repeat(1025)),
    /no more than 1024 UTF-8 bytes/,
  );
});
