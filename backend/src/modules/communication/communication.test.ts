import assert from 'node:assert/strict';
import test from 'node:test';
import { MessagingError } from '../messaging/messaging.errors';
import { announcementSchema, contactSearchSchema, directMessageSchema } from './communication.schemas';
import { assertCanBroadcast } from './communication.policy';

test('direct communication requires a recipient and bounded non-empty message', () => {
  assert.equal(directMessageSchema.safeParse({ recipientUserId: 'user-2', body: 'Hello there' }).success, true);
  assert.equal(directMessageSchema.safeParse({ recipientUserId: '', body: 'Hello' }).success, false);
  assert.equal(directMessageSchema.safeParse({ recipientUserId: 'user-2', body: '   ' }).success, false);
  assert.equal(directMessageSchema.safeParse({ recipientUserId: 'user-2', body: 'x'.repeat(5001) }).success, false);
});

test('announcement audience is constrained by role', () => {
  const announcement = { audience: 'ALL', subject: 'Service update', body: 'The platform will be updated.' };
  assert.equal(announcementSchema.safeParse(announcement).success, true);
  assert.equal(announcementSchema.safeParse({ ...announcement, subject: 'x' }).success, false);
  assert.doesNotThrow(() => assertCanBroadcast('ADMIN', 'ALL'));
  assert.doesNotThrow(() => assertCanBroadcast('ADMIN', 'JOB_SEEKER'));
  assert.doesNotThrow(() => assertCanBroadcast('EMPLOYER', 'JOB_SEEKER'));
  assert.throws(() => assertCanBroadcast('EMPLOYER', 'ALL'), (error) => error instanceof MessagingError && error.statusCode === 403);
  assert.throws(() => assertCanBroadcast('JOB_SEEKER', 'ALL'), (error) => error instanceof MessagingError && error.statusCode === 403);
  assert.throws(() => assertCanBroadcast('JOB_SEEKER', 'EMPLOYER'), (error) => error instanceof MessagingError && error.statusCode === 403);
});

test('contact search is bounded', () => {
  assert.equal(contactSearchSchema.safeParse({ q: 'Alem' }).success, true);
  assert.equal(contactSearchSchema.safeParse({ q: 'x'.repeat(101) }).success, false);
});
