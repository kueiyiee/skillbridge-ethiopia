import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import recruitmentEventsRouter from './recruitment-events.routes';
import { createEventInvitationPdf } from './event-document.pdf';
import { createRecruitmentEventSchema, updateRecruitmentEventSchema } from './recruitment-events.schemas';
import { expectedMigrationNames } from '../../infrastructure/database/migrate';
import { apiModules } from '../index';

const future = (hours: number) => new Date(Date.now() + hours * 60 * 60 * 1000).toISOString();
const validInput = () => ({
  requestId: '79dfaddf-9911-4a43-8271-d77f10017f4b',
  eventType: 'INTERVIEW' as const,
  title: 'Final interview',
  startsAt: future(24),
  timeZone: 'Africa/Addis_Ababa',
  applicationIds: ['app-1', 'app-2'],
});

test('event creation validates time windows, recipient bounds, and unique applications', () => {
  assert.equal(createRecruitmentEventSchema.safeParse(validInput()).success, true);
  assert.equal(createRecruitmentEventSchema.safeParse({
    ...validInput(),
    applicationIds: ['app-1', 'app-1'],
  }).success, false);
  assert.equal(createRecruitmentEventSchema.safeParse({
    ...validInput(),
    startsAt: future(-1),
  }).success, false);
  assert.equal(createRecruitmentEventSchema.safeParse({
    ...validInput(),
    startsAt: future(24),
    endsAt: future(12),
  }).success, false);
  assert.equal(createRecruitmentEventSchema.safeParse({
    ...validInput(),
    applicationIds: Array.from({ length: 31 }, (_, index) => `app-${index}`),
  }).success, false);
});

test('event rescheduling requires the idempotency key and valid future dates', () => {
  const parsed = updateRecruitmentEventSchema.safeParse({
    requestId: '79dfaddf-9911-4a43-8271-d77f10017f4b',
    title: 'Updated final interview',
    startsAt: future(48),
    timeZone: 'Africa/Addis_Ababa',
  });
  assert.equal(parsed.success, true);
  assert.equal(updateRecruitmentEventSchema.safeParse({
    requestId: 'invalid',
    title: 'Updated final interview',
    startsAt: future(48),
    timeZone: 'Africa/Addis_Ababa',
  }).success, false);
});

test('issued event invitation is an A4 PDF with a public verification reference', async () => {
  const pdf = await createEventInvitationPdf({
    reference: 'EVT-1234567890ABCDEF1234',
    verificationUrl: 'https://example.test/api/recruitment-events/documents/EVT-1234567890ABCDEF1234/verification',
    documentHash: 'a'.repeat(64),
    version: 1,
    eventType: 'EXAMINATION',
    title: 'Written assessment',
    startsAt: future(72),
    endsAt: null,
    timeZone: 'Africa/Addis_Ababa',
    location: 'Addis Ababa',
    instructions: 'Bring a valid identification document.',
    candidateName: 'Example Candidate',
    jobTitle: 'Operations Officer',
    employerName: 'Example Organization',
    generatedAt: new Date().toISOString(),
  });
  assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
  assert.ok(pdf.length > 1000);
});

test('recruitment event endpoints are mounted and the migration stores linked events and archived documents', async () => {
  assert.ok(apiModules.some((module) => module.path === '/api/recruitment-events' && module.router === recruitmentEventsRouter));
  assert.ok(expectedMigrationNames.includes('20261212000100_integrated_recruitment_events'));
  const paths = recruitmentEventsRouter.stack.flatMap((layer) => layer.route ? [layer.route.path] : []);
  assert.ok(paths.includes('/documents/:reference/verification'));
  assert.ok(paths.includes('/documents/:reference/download'));
  assert.ok(paths.includes('/me'));
  assert.ok(paths.includes('/me/:eventId'));
  const migration = await readFile(new URL('../../../../prisma/migrations/20261212000100_integrated_recruitment_events/migration.sql', import.meta.url), 'utf8');
  assert.match(migration, /CREATE TABLE `recruitment_events`/);
  assert.match(migration, /ADD COLUMN `recruitmentEventId`/);
  assert.match(migration, /ADD COLUMN `eventDocumentId`/);
  assert.match(migration, /CREATE TABLE `issued_event_documents`/);
  assert.match(migration, /`documentPdf` LONGBLOB NOT NULL/);
});
