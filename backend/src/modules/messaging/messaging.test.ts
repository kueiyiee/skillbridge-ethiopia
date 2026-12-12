import assert from 'node:assert/strict';
import test from 'node:test';
import { MessagingError } from './messaging.errors';
import { assertApplicationParticipant, assertInvitationCanBeAnswered } from './messaging.policy';
import {
  candidateReplySchema,
  employerMessageSchema,
  employerBulkMessageSchema,
  invitationResponseSchema,
} from './messaging.schemas';
import { db } from '../../infrastructure/database/drizzle';
import { sendBulkApplicationMessages } from './messaging.repository';

const thread = {
  candidateUserId: 'candidate-1',
  employerUserId: 'employer-1',
  employerVerified: true,
};

test('application conversations are limited to their candidate and verified employer', () => {
  assert.doesNotThrow(() => assertApplicationParticipant(thread, 'candidate-1', 'JOB_SEEKER'));
  assert.doesNotThrow(() => assertApplicationParticipant(thread, 'employer-1', 'EMPLOYER'));
  assert.throws(
    () => assertApplicationParticipant(thread, 'other-user', 'EMPLOYER'),
    (error) => error instanceof MessagingError && error.statusCode === 403,
  );
  assert.throws(
    () => assertApplicationParticipant({ ...thread, employerVerified: false }, 'employer-1', 'EMPLOYER'),
    (error) => error instanceof MessagingError && error.statusCode === 403,
  );
});

test('candidate replies require non-empty bounded content', () => {
  assert.equal(candidateReplySchema.safeParse({ body: ' Thank you for the update. ' }).success, true);
  assert.equal(candidateReplySchema.safeParse({ body: '   ' }).success, false);
  assert.equal(candidateReplySchema.safeParse({ body: 'x'.repeat(5001) }).success, false);
});

test('employer messages reject standalone interview invitations so scheduling remains event-linked', () => {
  assert.equal(employerMessageSchema.safeParse({ kind: 'SHORTLISTED', body: 'You have been shortlisted.' }).success, false);
  assert.equal(employerMessageSchema.safeParse({ kind: 'INTERVIEW_INVITATION', body: 'Please join us.' }).success, false);
  assert.equal(employerMessageSchema.safeParse({
    kind: 'INTERVIEW_INVITATION',
    body: 'Please join us.',
    dueAt: '2020-01-01T10:00:00.000Z',
  }).success, false);
  assert.equal(employerMessageSchema.safeParse({
    kind: 'INTERVIEW_INVITATION',
    body: 'Please join us.',
    dueAt: '2099-01-01T10:00:00.000Z',
  }).success, false);
  assert.equal(employerMessageSchema.safeParse({ kind: 'MESSAGE', body: 'Please contact our team.' }).success, true);
  assert.equal(employerMessageSchema.safeParse({ kind: 'APPLICATION_UPDATE', body: 'Unsupported direct update.' }).success, false);
});

test('bulk message recipients are unique, capped, and request IDs are required', () => {
  const requestId = '7b0dfe3c-274e-4d5f-b315-8041b47ce103';
  const validMessage = { requestId, applicationIds: ['app-1', 'app-2'], kind: 'MESSAGE', body: 'A relevant application update.' };
  assert.equal(employerBulkMessageSchema.safeParse(validMessage).success, true);
  assert.equal(employerBulkMessageSchema.safeParse({ ...validMessage, applicationIds: ['app-1', 'app-1'] }).success, false);
  assert.equal(employerBulkMessageSchema.safeParse({ ...validMessage, requestId: 'not-a-uuid' }).success, false);
  assert.equal(employerBulkMessageSchema.safeParse({ ...validMessage, applicationIds: Array.from({ length: 101 }, (_, index) => `app-${index}`) }).success, false);
  assert.equal(employerBulkMessageSchema.safeParse({
    ...validMessage,
    kind: 'SHORTLISTED',
    body: 'Congratulations, {{applicant_name}}. {{organisation_name}} shortlisted you for {{job_title}}.',
  }).success, true);
  assert.equal(employerBulkMessageSchema.safeParse({
    ...validMessage,
    kind: 'SHORTLISTED',
    body: 'Your application is shortlisted for {{unknown_field}}.',
  }).success, false);
  assert.equal(employerBulkMessageSchema.safeParse({
    ...validMessage,
    kind: 'INTERVIEW_INVITATION',
    dueAt: '2099-01-01T10:00:00.000Z',
  }).success, false);
});

test('bulk shortlisting updates application stages and personalizes private notifications atomically', async () => {
  const originalTransaction = db.transaction;
  const statements: Array<{ sql: string; params: unknown[] }> = [];
  let batchPayloadHash = '';
  let batchRecipientCount = 0;
  let batchCompletedAt: string | null = null;
  const candidates = [
    { applicationId: 'app-1', jobId: 'job-1', jobTitle: 'Registered Nurse', applicationStatus: 'APPLIED', candidateUserId: 'candidate-1', candidateName: 'Amina Bekele', employerUserId: 'employer-1', employerName: 'Health Partners', employerVerified: true },
    { applicationId: 'app-2', jobId: 'job-1', jobTitle: 'Registered Nurse', applicationStatus: 'SCREENING', candidateUserId: 'candidate-2', candidateName: 'Dawit Tesfaye', employerUserId: 'employer-1', employerName: 'Health Partners', employerVerified: true },
  ];

  db.transaction = async <T>(
    callback: (transaction: {
      query: <Row = unknown>(sql: string, params?: unknown[]) => Promise<{ rows: Row[]; rowCount: number }>;
    }) => Promise<T>,
  ) => callback({
    query: async <Row = unknown>(sql: string, params: unknown[] = []) => {
      statements.push({ sql, params });
      if (sql.includes('SELECT ja.id AS "applicationId"')) {
        const application = candidates.find((candidate) => candidate.applicationId === params[0]);
        return { rows: (application ? [application] : []) as Row[], rowCount: application ? 1 : 0 };
      }
      if (sql.includes('INSERT INTO employer_message_batches')) {
        batchPayloadHash = String(params[2]);
        return { rows: [] as Row[], rowCount: 1 };
      }
      if (sql.includes('SELECT "senderUserId", "payloadHash"')) {
        return {
          rows: [{
            senderUserId: 'employer-1',
            payloadHash: batchPayloadHash,
            recipientCount: batchRecipientCount,
            completedAt: batchCompletedAt,
          }] as Row[],
          rowCount: 1,
        };
      }
      if (sql.startsWith('UPDATE job_applications')) {
        const application = candidates.find((candidate) => candidate.applicationId === params[1]);
        if (application) application.applicationStatus = String(params[0]);
      }
      if (sql.startsWith('UPDATE employer_message_batches')) {
        batchRecipientCount = Number(params[0]);
        batchCompletedAt = '2026-12-12T00:00:00.000Z';
      }
      return { rows: [] as Row[], rowCount: 1 };
    },
  });

  try {
    const result = await sendBulkApplicationMessages({
      userId: 'employer-1',
      requestId: '7b0dfe3c-274e-4d5f-b315-8041b47ce103',
      applicationIds: ['app-1', 'app-2'],
      kind: 'SHORTLISTED',
      subject: 'Shortlisted for {{job_title}}',
      body: 'Congratulations, {{applicant_name}}. {{organisation_name}} shortlisted you for {{job_title}}.',
    });

    const stageUpdates = statements.filter(({ sql }) => sql.startsWith('UPDATE job_applications'));
    const messages = statements.filter(({ sql }) => sql.includes('INSERT INTO application_messages'));
    assert.deepEqual(result, { duplicate: false, recipientCount: 2 });
    assert.equal(stageUpdates.length, 2);
    assert.ok(stageUpdates.every(({ params }) => params[0] === 'SHORTLISTED'));
    assert.equal(messages.length, 2);
    assert.deepEqual(messages.map(({ params }) => params[7]), [
      'Congratulations, Amina Bekele. Health Partners shortlisted you for Registered Nurse.',
      'Congratulations, Dawit Tesfaye. Health Partners shortlisted you for Registered Nurse.',
    ]);
    assert.ok(messages.every(({ params }) => params[6] === 'Shortlisted for Registered Nurse'));
    assert.ok(messages.every(({ params }) => params[5] === 'SHORTLISTED'));
    assert.ok(statements.some(({ sql, params }) => sql.includes('INSERT INTO platform_audit_logs') && String(params[3]).includes('SHORTLISTED')));

    const retry = await sendBulkApplicationMessages({
      userId: 'employer-1',
      requestId: '7b0dfe3c-274e-4d5f-b315-8041b47ce103',
      applicationIds: ['app-1', 'app-2'],
      kind: 'SHORTLISTED',
      subject: 'Shortlisted for {{job_title}}',
      body: 'Congratulations, {{applicant_name}}. {{organisation_name}} shortlisted you for {{job_title}}.',
    });
    assert.deepEqual(retry, { duplicate: true, recipientCount: 2 });
    assert.equal(statements.filter(({ sql }) => sql.includes('INSERT INTO application_messages')).length, 2);
  } finally {
    db.transaction = originalTransaction;
  }
});

test('only the intended candidate can respond once to a pending interview invitation', () => {
  const invitation = {
    recipientUserId: 'candidate-1',
    kind: 'INTERVIEW_INVITATION',
    actionStatus: 'PENDING',
  };
  assert.doesNotThrow(() => assertInvitationCanBeAnswered(invitation, 'candidate-1'));
  assert.throws(
    () => assertInvitationCanBeAnswered(invitation, 'other-user'),
    (error) => error instanceof MessagingError && error.statusCode === 404,
  );
  assert.throws(
    () => assertInvitationCanBeAnswered({ ...invitation, actionStatus: 'ACCEPTED' }, 'candidate-1'),
    (error) => error instanceof MessagingError && error.statusCode === 409,
  );
  assert.equal(invitationResponseSchema.safeParse({ response: 'ACCEPTED' }).success, true);
  assert.equal(invitationResponseSchema.safeParse({ response: 'PENDING' }).success, false);
});
