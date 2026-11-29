import assert from 'node:assert/strict';
import test from 'node:test';
import { isDurableUploadStorageConfigured } from './upload-storage';

test('development may use local storage for development workflows', () => {
  const original = process.env.NODE_ENV;
  try {
    process.env.NODE_ENV = 'development';
    delete process.env.UPLOAD_STORAGE_DURABLE;
    assert.equal(isDurableUploadStorageConfigured(), true);
  } finally {
    if (original === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = original;
  }
});

test('production uploads fail closed unless durable storage is explicitly confirmed', () => {
  const originalEnv = process.env.NODE_ENV;
  const originalStorage = process.env.UPLOAD_STORAGE_DURABLE;
  try {
    process.env.NODE_ENV = 'production';
    delete process.env.UPLOAD_STORAGE_DURABLE;
    assert.equal(isDurableUploadStorageConfigured(), false);
    process.env.UPLOAD_STORAGE_DURABLE = 'false';
    assert.equal(isDurableUploadStorageConfigured(), false);
    process.env.UPLOAD_STORAGE_DURABLE = 'true';
    assert.equal(isDurableUploadStorageConfigured(), true);
  } finally {
    if (originalEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = originalEnv;
    if (originalStorage === undefined) delete process.env.UPLOAD_STORAGE_DURABLE;
    else process.env.UPLOAD_STORAGE_DURABLE = originalStorage;
  }
});
