import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { db } from '../../infrastructure/database/drizzle';
import { assertApplicationStatusTransition } from '../employers/employers.policy';
import type { ApplicationStatus } from '../../../../shared/types';
import { RecruitmentEventError } from './recruitment-events.errors';
import { createEventInvitationPdf, type EventInvitationSnapshot } from './event-document.pdf';
import type { CreateRecruitmentEventInput, UpdateRecruitmentEventInput } from './recruitment-events.types';

type QueryResult<T> = { rows: T[]; rowCount: number };
type Query = <T = unknown>(sql: string, params?: unknown[]) => Promise<QueryResult<T>>;
type EventType = 'INTERVIEW' | 'EXAMINATION';
type EventStatus = 'SCHEDULED' | 'CANCELLED';

interface ParticipantRow {
  applicationId: string;
  jobId: string;
  applicationStatus: string;
  candidateUserId: string;
  candidateName: string;
  jobTitle: string;
  employerName: string;
  employerLogoUrl: string | null;
}

interface EventRow {
  id: string;
  employerId: string;
  createdByUserId: string;
  requestId?: string;
  requestHash?: string;
  lastMutationId?: string | null;
  lastMutationHash?: string | null;
  eventType: EventType;
  title: string;
  startsAt: string | Date;
  endsAt: string | Date | null;
  timeZone: string;
  location: string | null;
  instructions: string | null;
  status: EventStatus;
  createdAt: string | Date;
  updatedAt: string | Date;
}

function getTargetStage(eventType: EventType) {
  return eventType === 'INTERVIEW' ? 'INTERVIEW_SCHEDULED' : 'TECHNICAL_ASSESSMENT';
}

function messageKind(eventType: EventType) {
  return eventType === 'INTERVIEW' ? 'INTERVIEW_INVITATION' : 'ASSESSMENT_REQUEST';
}

function sqlUtc(value: string): string {
  return new Date(value).toISOString().slice(0, 23).replace('T', ' ');
}

function iso(value: string | Date | null): string | null {
  if (value === null) return null;
  const date = value instanceof Date ? value : new Date(value.includes('T') ? value : `${value.replace(' ', 'T')}Z`);
  if (Number.isNaN(date.valueOf())) throw new Error('Stored recruitment event has an invalid timestamp.');
  return date.toISOString();
}

function verificationBaseUrl(): URL {
  const configured = process.env.PUBLIC_APP_URL || process.env.APP_URL;
  if (!configured) throw new Error('PUBLIC_APP_URL (or APP_URL) must be configured before issuing event invitations.');
  const base = new URL(configured);
  if (process.env.NODE_ENV === 'production' && base.protocol !== 'https:') {
    throw new Error('Recruitment invitation verification requires HTTPS in production.');
  }
  return base;
}

async function loadOrganizationLogo(logoUrl: string | null): Promise<Buffer | undefined> {
  const match = /^\/api\/profile\/media\/([0-9a-f-]{36}\.(?:jpg|png))$/i.exec(logoUrl || '');
  if (!match) return undefined;
  const directory = path.resolve(process.env.PROFILE_MEDIA_DIRECTORY || path.join(process.cwd(), 'data', 'profile-media'));
  return readFile(path.join(directory, match[1]));
}

function createInvitationSnapshot(
  event: Pick<EventRow, 'id' | 'eventType' | 'title' | 'startsAt' | 'endsAt' | 'timeZone' | 'location' | 'instructions'>,
  participant: ParticipantRow,
  reference: string,
  version: number,
  employerName: string,
  generatedAt: string,
  baseUrl: URL,
): EventInvitationSnapshot {
  const snapshot = {
    reference,
    verificationUrl: new URL(`/api/recruitment-events/documents/${encodeURIComponent(reference)}`, baseUrl).toString(),
    documentHash: '',
    version,
    eventType: event.eventType,
    title: event.title,
    startsAt: iso(event.startsAt)!,
    endsAt: iso(event.endsAt),
    timeZone: event.timeZone,
    location: event.location,
    instructions: event.instructions,
    candidateName: participant.candidateName,
    jobTitle: participant.jobTitle,
    employerName,
    generatedAt,
  };
  snapshot.documentHash = createHash('sha256').update(JSON.stringify(snapshot)).digest('hex');
  return snapshot;
}

async function saveInvitationDocument(
  query: Query,
  event: EventRow,
  participant: ParticipantRow,
  employerId: string,
  issuerUserId: string,
  version: number,
  employerName: string,
  baseUrl: URL,
): Promise<string> {
  const reference = `EVT-${randomBytes(10).toString('hex').toUpperCase()}`;
  const generatedAt = new Date().toISOString();
  const snapshot = createInvitationSnapshot(event, participant, reference, version, employerName, generatedAt, baseUrl);
  const logo = await loadOrganizationLogo(participant.employerLogoUrl);
  const pdf = await createEventInvitationPdf(snapshot, logo);
  await query(
    `INSERT INTO issued_event_documents
      (id, eventId, applicationId, employerId, issuerUserId, version, documentTitle, generatedAt, documentSnapshot, documentHash, documentPdf, status)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'VALID')`,
    [
      reference, event.id, participant.applicationId, employerId, issuerUserId, version,
      snapshot.eventType === 'INTERVIEW' ? 'Interview invitation' : 'Examination invitation',
      sqlUtc(generatedAt), JSON.stringify(snapshot), snapshot.documentHash, pdf,
    ],
  );
  return reference;
}

async function getEmployerForUpdate(query: Query, userId: string) {
  const result = await query<{ id: string; companyName: string; logoUrl: string | null }>(
    `SELECT id, "companyName", "logoUrl" FROM employer_profiles
     WHERE "userId" = $1 AND "archivedAt" IS NULL AND "isApproved" = true FOR UPDATE`,
    [userId],
  );
  return result.rows[0];
}

async function getApplicationsForEvent(
  query: Query,
  employerUserId: string,
  applicationIds: string[],
): Promise<ParticipantRow[]> {
  const placeholders = applicationIds.map((_, index) => `$${index + 2}`).join(', ');
  const result = await query<ParticipantRow>(
    `SELECT ja.id AS "applicationId", ja."jobId", ja.status AS "applicationStatus",
            jsp."userId" AS "candidateUserId", candidate."fullName" AS "candidateName",
            j.title AS "jobTitle", ep."companyName" AS "employerName", ep."logoUrl" AS "employerLogoUrl"
     FROM job_applications ja
     JOIN jobs j ON j.id = ja."jobId" AND j."archivedAt" IS NULL
     JOIN employer_profiles ep ON ep.id = j."employerId" AND ep."archivedAt" IS NULL AND ep."isApproved" = true
     JOIN job_seeker_profiles jsp ON jsp.id = ja."jobSeekerId"
     JOIN users candidate ON candidate.id = jsp."userId" AND candidate."archivedAt" IS NULL AND candidate."isActive" = true
     WHERE ep."userId" = $1 AND ja."id" IN (${placeholders}) AND ja."archivedAt" IS NULL
     ORDER BY ja.id FOR UPDATE`,
    [employerUserId, ...applicationIds],
  );
  return result.rows;
}

function eventMessageBody(event: Pick<EventRow, 'eventType' | 'title' | 'startsAt' | 'timeZone' | 'location' | 'instructions'>) {
  const start = iso(event.startsAt)!;
  const eventLabel = event.eventType === 'INTERVIEW' ? 'interview' : 'examination';
  return [
    `You are invited to a ${eventLabel}: ${event.title}.`,
    `Starts: ${start} (${event.timeZone}).`,
    event.location ? `Location: ${event.location}.` : '',
    event.instructions || '',
    'Your official, personalised invitation is attached to this message.',
  ].filter(Boolean).join('\n\n');
}

async function createNotificationsAndDocuments(
  query: Query,
  event: EventRow,
  participants: ParticipantRow[],
  employer: { id: string; companyName: string; logoUrl: string | null },
  actorUserId: string,
  baseUrl: URL,
  issueDocuments = true,
) {
  const targetStatus = getTargetStage(event.eventType);
  const kind = messageKind(event.eventType);
  const results: Array<{ applicationId: string; documentReference?: string }> = [];
  for (const participant of participants) {
    await query(
      `INSERT INTO recruitment_event_applications
        (eventId, applicationId, previousStatus, scheduledStatus)
       VALUES ($1, $2, $3, $4)`,
      [event.id, participant.applicationId, participant.applicationStatus, targetStatus],
    );
    if (participant.applicationStatus !== targetStatus) {
      assertApplicationStatusTransition(participant.applicationStatus as ApplicationStatus, targetStatus);
      await query(
        'UPDATE job_applications SET status = $1, "updatedAt" = CURRENT_TIMESTAMP WHERE id = $2',
        [targetStatus, participant.applicationId],
      );
      await query(
        `INSERT INTO platform_audit_logs (id, "userId", action, "entityType", "entityId", details)
         VALUES ($1, $2, 'APPLICATION_STAGE_UPDATED', 'JobApplication', $3, $4)`,
        [`audit-${randomUUID()}`, actorUserId, participant.applicationId, `Stage changed to ${targetStatus} by recruitment event ${event.id}.`],
      );
    }
    const documentReference = issueDocuments
      ? await saveInvitationDocument(query, event, participant, employer.id, actorUserId, 1, employer.companyName, baseUrl)
      : undefined;
    await query(
      `INSERT INTO application_messages
        (id, applicationId, senderUserId, recipientUserId, recruitmentEventId, eventDocumentId, kind, subject, body, dueAt, actionStatus, createdAt)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NULL, $10, CURRENT_TIMESTAMP)`,
      [
        `msg-${randomUUID()}`, participant.applicationId, actorUserId, participant.candidateUserId,
        event.id, documentReference ?? null, kind, event.title, eventMessageBody(event),
        event.eventType === 'INTERVIEW' ? 'PENDING' : 'NONE',
      ],
    );
    results.push({ applicationId: participant.applicationId, ...(documentReference ? { documentReference } : {}) });
  }
  return results;
}

export async function createRecruitmentEvent(actorUserId: string, input: CreateRecruitmentEventInput) {
  const baseUrl = verificationBaseUrl();
  const { requestId, ...payload } = input;
  const requestHash = createHash('sha256').update(JSON.stringify(payload)).digest('hex');
  return db.transaction(async ({ query }) => {
    const employer = await getEmployerForUpdate(query, actorUserId);
    if (!employer) throw new RecruitmentEventError('A verified employer organization is required to schedule recruitment events.', 403);
    const priorRequest = await query<{ id: string; requestHash: string }>(
      `SELECT id, requestHash FROM recruitment_events WHERE createdByUserId = $1 AND requestId = $2 FOR UPDATE`,
      [actorUserId, requestId],
    );
    if (priorRequest.rows[0]) {
      if (priorRequest.rows[0].requestHash !== requestHash) {
        throw new RecruitmentEventError('This scheduling request ID was already used for different event details.', 409);
      }
      return { eventId: priorRequest.rows[0].id, recipientCount: input.applicationIds.length, duplicate: true };
    }
    const participants = await getApplicationsForEvent(query, actorUserId, input.applicationIds);
    if (participants.length !== input.applicationIds.length) {
      throw new RecruitmentEventError('One or more selected applications are unavailable to this organization.', 404);
    }
    const targetStatus = getTargetStage(input.eventType);
    for (const participant of participants) {
      if (participant.applicationStatus !== targetStatus) {
        assertApplicationStatusTransition(participant.applicationStatus as ApplicationStatus, targetStatus);
      }
    }
    const eventId = `evt-${randomUUID()}`;
    const event: EventRow = {
      id: eventId,
      employerId: employer.id,
      createdByUserId: actorUserId,
      requestId,
      requestHash,
      eventType: input.eventType,
      title: input.title,
      startsAt: input.startsAt,
      endsAt: input.endsAt ?? null,
      timeZone: input.timeZone,
      location: input.location || null,
      instructions: input.instructions || null,
      status: 'SCHEDULED',
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    await query(
      `INSERT INTO recruitment_events
        (id, employerId, createdByUserId, requestId, requestHash, eventType, title, startsAt, endsAt, timeZone, location, instructions, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, 'SCHEDULED')
       ON DUPLICATE KEY UPDATE id = id`,
      [
        eventId, employer.id, actorUserId, requestId, requestHash, input.eventType, input.title, sqlUtc(input.startsAt),
        input.endsAt ? sqlUtc(input.endsAt) : null, input.timeZone, input.location || null, input.instructions || null,
      ],
    );
    const storedRequest = await query<{ id: string; requestHash: string }>(
      'SELECT id, requestHash FROM recruitment_events WHERE createdByUserId = $1 AND requestId = $2 FOR UPDATE',
      [actorUserId, requestId],
    );
    const stored = storedRequest.rows[0];
    if (!stored) throw new Error('The recruitment event request could not be persisted.');
    if (stored.id !== eventId) {
      if (stored.requestHash !== requestHash) {
        throw new RecruitmentEventError('This scheduling request ID was already used for different event details.', 409);
      }
      return { eventId: stored.id, recipientCount: input.applicationIds.length, notifications: [], duplicate: true };
    }
    const notifications = await createNotificationsAndDocuments(query, event, participants, employer, actorUserId, baseUrl);
    await query(
      `INSERT INTO platform_audit_logs (id, "userId", action, "entityType", "entityId", details)
       VALUES ($1, $2, 'RECRUITMENT_EVENT_SCHEDULED', 'RecruitmentEvent', $3, $4)`,
      [`audit-${randomUUID()}`, actorUserId, eventId, `${input.eventType} scheduled for ${participants.length} application(s).`],
    );
    return { eventId, recipientCount: participants.length, notifications, duplicate: false };
  });
}

export async function listRecruitmentEvents(actorUserId: string) {
  const employerResult = await db.query<{ id: string }>(
    'SELECT id FROM employer_profiles WHERE "userId" = $1 AND "archivedAt" IS NULL AND "isApproved" = true',
    [actorUserId],
  );
  const employer = employerResult.rows[0];
  if (!employer) throw new RecruitmentEventError('A verified employer organization is required to view recruitment events.', 403);
  const eventsResult = await db.query<EventRow & {
    participantCount: number | string;
    acceptedCount: number | string;
    declinedCount: number | string;
  }>(
    `SELECT e.id, e.employerId, e.createdByUserId, e.eventType, e.title,
            DATE_FORMAT(e.startsAt, '%Y-%m-%dT%H:%i:%s.%fZ') AS startsAt,
            DATE_FORMAT(e.endsAt, '%Y-%m-%dT%H:%i:%s.%fZ') AS endsAt,
            e.timeZone, e.location, e.instructions, e.status,
            DATE_FORMAT(e.createdAt, '%Y-%m-%dT%H:%i:%s.%fZ') AS createdAt,
            DATE_FORMAT(e.updatedAt, '%Y-%m-%dT%H:%i:%s.%fZ') AS updatedAt,
            COUNT(DISTINCT event_application.applicationId) AS participantCount,
            SUM(CASE WHEN invitation.actionStatus = 'ACCEPTED' THEN 1 ELSE 0 END) AS acceptedCount,
            SUM(CASE WHEN invitation.actionStatus = 'DECLINED' THEN 1 ELSE 0 END) AS declinedCount
     FROM recruitment_events e
     LEFT JOIN (
       SELECT latest."recruitmentEventId", latest.applicationId, latest."actionStatus"
       FROM (
         SELECT m."recruitmentEventId", m.applicationId, m."actionStatus",
                ROW_NUMBER() OVER (
                  PARTITION BY m."recruitmentEventId", m.applicationId
                  ORDER BY m."createdAt" DESC, m.id DESC
                ) AS position
         FROM application_messages m
         WHERE m."recruitmentEventId" IS NOT NULL AND m.kind IN ('INTERVIEW_INVITATION', 'ASSESSMENT_REQUEST')
       ) latest
       WHERE latest.position = 1
     ) invitation ON invitation."recruitmentEventId" = e.id
     LEFT JOIN recruitment_event_applications event_application
       ON event_application.eventId = e.id AND event_application.applicationId = invitation.applicationId
     WHERE e.employerId = $1
     GROUP BY e.id
     ORDER BY e.startsAt DESC LIMIT 100`,
    [employer.id],
  );
  const events = eventsResult.rows.map((row) => ({
    ...row,
    startsAt: iso(row.startsAt)!,
    endsAt: iso(row.endsAt),
    createdAt: iso(row.createdAt)!,
    updatedAt: iso(row.updatedAt)!,
    participantCount: Number(row.participantCount),
    acceptedCount: Number(row.acceptedCount),
    declinedCount: Number(row.declinedCount),
  }));
  if (events.length === 0) return events;
  const eventIds = events.map((event) => event.id);
  const placeholders = eventIds.map((_, index) => `$${index + 1}`).join(', ');
  const participantResult = await db.query<{
    eventId: string;
    applicationId: string;
    candidateName: string;
    jobTitle: string;
    actionStatus: string;
    documentReference: string | null;
    documentVersion: number | string | null;
    documentStatus: 'VALID' | 'SUPERSEDED' | 'REVOKED' | null;
  }>(
    `SELECT m."recruitmentEventId" AS eventId, m.applicationId, u."fullName" AS candidateName, j.title AS jobTitle,
            m."actionStatus", document.id AS documentReference, document.version AS documentVersion,
            document.status AS documentStatus
     FROM application_messages m
     JOIN recruitment_event_applications event_application
       ON event_application.eventId = m."recruitmentEventId" AND event_application.applicationId = m.applicationId
     JOIN (
       SELECT ranked.id
       FROM (
         SELECT id,
                ROW_NUMBER() OVER (
                  PARTITION BY "recruitmentEventId", applicationId
                  ORDER BY "createdAt" DESC, id DESC
                ) AS position
         FROM application_messages
         WHERE "recruitmentEventId" IN (${placeholders}) AND kind IN ('INTERVIEW_INVITATION', 'ASSESSMENT_REQUEST')
       ) ranked
       WHERE ranked.position = 1
     ) latest ON latest.id = m.id
     JOIN job_applications ja ON ja.id = m.applicationId
     JOIN job_seeker_profiles jsp ON jsp.id = ja."jobSeekerId"
     JOIN users u ON u.id = jsp."userId"
     JOIN jobs j ON j.id = ja."jobId"
     LEFT JOIN issued_event_documents document
       ON document.eventId = m."recruitmentEventId" AND document.applicationId = m.applicationId
     WHERE m.kind IN ('INTERVIEW_INVITATION', 'ASSESSMENT_REQUEST')
     ORDER BY u."fullName", document.version DESC`,
    eventIds,
  );
  const participantsByEvent = new Map<string, Map<string, {
    applicationId: string;
    candidateName: string;
    jobTitle: string;
    responseStatus: string;
    documents: Array<{ reference: string; version: number; status: string }>;
  }>>();
  for (const participant of participantResult.rows) {
    const bucket = participantsByEvent.get(participant.eventId) ?? new Map();
    const person = bucket.get(participant.applicationId) ?? {
      applicationId: participant.applicationId,
      candidateName: participant.candidateName,
      jobTitle: participant.jobTitle,
      responseStatus: participant.actionStatus,
      documents: [],
    };
    if (participant.documentReference && participant.documentVersion && participant.documentStatus) {
      person.documents.push({
        reference: participant.documentReference,
        version: Number(participant.documentVersion),
        status: participant.documentStatus,
      });
    }
    bucket.set(participant.applicationId, person);
    participantsByEvent.set(participant.eventId, bucket);
  }
  return events.map((event) => ({
    ...event,
    participants: [...(participantsByEvent.get(event.id)?.values() ?? [])].map((participant) => ({
      ...participant,
      responseStatus: participant.responseStatus as 'NONE' | 'PENDING' | 'ACCEPTED' | 'DECLINED',
      documents: participant.documents.map((document) => ({
        ...document,
        status: document.status as 'VALID' | 'SUPERSEDED' | 'REVOKED',
      })),
    })),
  }));
}

export async function getRecruitmentEventAnalytics(actorUserId: string) {
  const employerResult = await db.query<{ id: string }>(
    'SELECT id FROM employer_profiles WHERE "userId" = $1 AND "archivedAt" IS NULL AND "isApproved" = true',
    [actorUserId],
  );
  const employer = employerResult.rows[0];
  if (!employer) throw new RecruitmentEventError('A verified employer organization is required to view recruitment analytics.', 403);
  const [eventsResult, participantResult] = await Promise.all([
    db.query<{
      scheduledEvents: number | string;
      upcomingInterviews: number | string;
      upcomingExaminations: number | string;
    }>(
      `SELECT COUNT(*) AS scheduledEvents,
              SUM(CASE WHEN eventType = 'INTERVIEW' AND startsAt >= CURRENT_TIMESTAMP THEN 1 ELSE 0 END) AS upcomingInterviews,
              SUM(CASE WHEN eventType = 'EXAMINATION' AND startsAt >= CURRENT_TIMESTAMP THEN 1 ELSE 0 END) AS upcomingExaminations
       FROM recruitment_events WHERE employerId = $1 AND status = 'SCHEDULED'`,
      [employer.id],
    ),
    db.query<{
      totalInvitations: number | string;
      acceptedInvitations: number | string;
      declinedInvitations: number | string;
      pendingInterviewResponses: number | string;
    }>(
      `SELECT COUNT(*) AS totalInvitations,
              SUM(CASE WHEN latest.actionStatus = 'ACCEPTED' THEN 1 ELSE 0 END) AS acceptedInvitations,
              SUM(CASE WHEN latest.actionStatus = 'DECLINED' THEN 1 ELSE 0 END) AS declinedInvitations,
              SUM(CASE WHEN latest.actionStatus = 'PENDING' AND latest.kind = 'INTERVIEW_INVITATION' THEN 1 ELSE 0 END) AS pendingInterviewResponses
       FROM (
         SELECT m.applicationId, m."recruitmentEventId", m."actionStatus", m.kind
         FROM application_messages m
         JOIN (
           SELECT ranked."recruitmentEventId", ranked.applicationId, ranked.id
           FROM (
             SELECT m2."recruitmentEventId", m2.applicationId, m2.id,
                    ROW_NUMBER() OVER (
                      PARTITION BY m2."recruitmentEventId", m2.applicationId
                      ORDER BY m2."createdAt" DESC, m2.id DESC
                    ) AS position
             FROM application_messages m2
             JOIN recruitment_event_applications event_application
               ON event_application.eventId = m2."recruitmentEventId" AND event_application.applicationId = m2.applicationId
             JOIN recruitment_events e ON e.id = m2."recruitmentEventId"
             WHERE e.employerId = $1 AND e.status = 'SCHEDULED'
               AND m2.kind IN ('INTERVIEW_INVITATION', 'ASSESSMENT_REQUEST')
           ) ranked
           WHERE ranked.position = 1
         ) latestTime ON latestTime.id = m.id
         WHERE m.kind IN ('INTERVIEW_INVITATION', 'ASSESSMENT_REQUEST')
       ) latest`,
      [employer.id],
    ),
  ]);
  const events = eventsResult.rows[0];
  const participants = participantResult.rows[0];
  return {
    scheduledEvents: Number(events?.scheduledEvents ?? 0),
    upcomingInterviews: Number(events?.upcomingInterviews ?? 0),
    upcomingExaminations: Number(events?.upcomingExaminations ?? 0),
    totalInvitations: Number(participants?.totalInvitations ?? 0),
    acceptedInvitations: Number(participants?.acceptedInvitations ?? 0),
    declinedInvitations: Number(participants?.declinedInvitations ?? 0),
    pendingInterviewResponses: Number(participants?.pendingInterviewResponses ?? 0),
  };
}

export async function updateRecruitmentEvent(actorUserId: string, eventId: string, input: UpdateRecruitmentEventInput) {
  const baseUrl = verificationBaseUrl();
  const { requestId, ...payload } = input;
  const requestHash = createHash('sha256').update(JSON.stringify(payload)).digest('hex');
  return db.transaction(async ({ query }) => {
    const employer = await getEmployerForUpdate(query, actorUserId);
    if (!employer) throw new RecruitmentEventError('A verified employer organization is required to update recruitment events.', 403);
    const eventResult = await query<EventRow>(
      `SELECT id, employerId, createdByUserId, requestId, requestHash, lastMutationId, lastMutationHash,
              eventType, title, DATE_FORMAT(startsAt, '%Y-%m-%dT%H:%i:%s.%fZ') AS startsAt,
              DATE_FORMAT(endsAt, '%Y-%m-%dT%H:%i:%s.%fZ') AS endsAt, timeZone, location, instructions,
              status, createdAt, updatedAt
       FROM recruitment_events WHERE id = $1 AND employerId = $2 FOR UPDATE`,
      [eventId, employer.id],
    );
    const existing = eventResult.rows[0];
    if (!existing) throw new RecruitmentEventError('Recruitment event not found.', 404);
    if (existing.status !== 'SCHEDULED') throw new RecruitmentEventError('Cancelled recruitment events cannot be changed.', 409);
    if (existing.lastMutationId === requestId) {
      if (existing.lastMutationHash !== requestHash) {
        throw new RecruitmentEventError('This update request ID was already used for different event details.', 409);
      }
      return { eventId, recipientCount: 0, notifications: [], duplicate: true };
    }
    const participantResult = await query<ParticipantRow>(
      `SELECT DISTINCT ja.id AS "applicationId", ja."jobId", ja.status AS "applicationStatus",
              jsp."userId" AS "candidateUserId", candidate."fullName" AS "candidateName",
              j.title AS "jobTitle", ep."companyName" AS "employerName", ep."logoUrl" AS "employerLogoUrl"
       FROM recruitment_event_applications event_application
       JOIN application_messages m ON m."recruitmentEventId" = event_application.eventId
         AND m.applicationId = event_application.applicationId
       JOIN job_applications ja ON ja.id = m.applicationId AND ja."archivedAt" IS NULL
       JOIN jobs j ON j.id = ja."jobId"
       JOIN employer_profiles ep ON ep.id = j."employerId"
       JOIN job_seeker_profiles jsp ON jsp.id = ja."jobSeekerId"
       JOIN users candidate ON candidate.id = jsp."userId" AND candidate."isActive" = true
       WHERE event_application.eventId = $1 AND m.kind IN ('INTERVIEW_INVITATION', 'ASSESSMENT_REQUEST')
       ORDER BY ja.id FOR UPDATE`,
      [eventId],
    );
    const participants = participantResult.rows;
    if (participants.length === 0) throw new RecruitmentEventError('The event has no active application recipients.', 409);
    const updatedEvent = {
      ...existing,
      title: input.title,
      startsAt: input.startsAt,
      endsAt: input.endsAt ?? null,
      timeZone: input.timeZone,
      location: input.location || null,
      instructions: input.instructions || null,
      updatedAt: new Date(),
    };
    await query(
      `UPDATE recruitment_events SET title = $1, startsAt = $2, endsAt = $3, timeZone = $4,
       location = $5, instructions = $6, lastMutationId = $7, lastMutationHash = $8,
       updatedAt = CURRENT_TIMESTAMP WHERE id = $9 AND employerId = $10`,
      [
        updatedEvent.title, sqlUtc(input.startsAt), input.endsAt ? sqlUtc(input.endsAt) : null,
        updatedEvent.timeZone, updatedEvent.location, updatedEvent.instructions, requestId, requestHash, eventId, employer.id,
      ],
    );
    const notifications: Array<{ applicationId: string; documentReference: string }> = [];
    for (const participant of participants) {
      const versions = await query<{ nextVersion: number | string }>(
        `SELECT COALESCE(MAX(version), 0) + 1 AS nextVersion
         FROM issued_event_documents WHERE eventId = $1 AND applicationId = $2`,
        [eventId, participant.applicationId],
      );
      const version = Number(versions.rows[0]?.nextVersion ?? 1);
      await query(
        `UPDATE issued_event_documents SET status = 'SUPERSEDED'
         WHERE eventId = $1 AND applicationId = $2 AND status = 'VALID'`,
        [eventId, participant.applicationId],
      );
      const documentReference = await saveInvitationDocument(
        query, updatedEvent, participant, employer.id, actorUserId, version, employer.companyName, baseUrl,
      );
      await query(
        `INSERT INTO application_messages
          (id, applicationId, senderUserId, recipientUserId, recruitmentEventId, eventDocumentId, kind, subject, body, dueAt, actionStatus, createdAt)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NULL, $10, CURRENT_TIMESTAMP)`,
        [
          `msg-${randomUUID()}`, participant.applicationId, actorUserId, participant.candidateUserId,
          eventId, documentReference, messageKind(existing.eventType), `Updated: ${updatedEvent.title}`,
          eventMessageBody(updatedEvent), existing.eventType === 'INTERVIEW' ? 'PENDING' : 'NONE',
        ],
      );
      notifications.push({ applicationId: participant.applicationId, documentReference });
    }
    await query(
      `INSERT INTO platform_audit_logs (id, "userId", action, "entityType", "entityId", details)
       VALUES ($1, $2, 'RECRUITMENT_EVENT_RESCHEDULED', 'RecruitmentEvent', $3, $4)`,
      [`audit-${randomUUID()}`, actorUserId, eventId, `Event rescheduled; ${participants.length} applicant(s) received a new invitation version.`],
    );
    return { eventId, recipientCount: participants.length, notifications, duplicate: false };
  });
}

export async function cancelRecruitmentEvent(actorUserId: string, eventId: string) {
  return db.transaction(async ({ query }) => {
    const employer = await getEmployerForUpdate(query, actorUserId);
    if (!employer) throw new RecruitmentEventError('A verified employer organization is required to cancel recruitment events.', 403);
    const eventResult = await query<EventRow>(
      'SELECT * FROM recruitment_events WHERE id = $1 AND employerId = $2 FOR UPDATE',
      [eventId, employer.id],
    );
    const event = eventResult.rows[0];
    if (!event) throw new RecruitmentEventError('Recruitment event not found.', 404);
    if (event.status === 'CANCELLED') return { eventId, recipientCount: 0, duplicate: true };
    const messages = await query<{ applicationId: string; candidateUserId: string }>(
      `SELECT latest.applicationId, latest."recipientUserId" AS candidateUserId
       FROM application_messages m
       JOIN (
         SELECT ranked.id, ranked.applicationId, ranked."recipientUserId"
         FROM (
           SELECT id, applicationId, "recipientUserId",
                  ROW_NUMBER() OVER (PARTITION BY applicationId ORDER BY "createdAt" DESC, id DESC) AS position
           FROM application_messages
           WHERE "recruitmentEventId" = $1 AND kind IN ('INTERVIEW_INVITATION', 'ASSESSMENT_REQUEST')
         ) ranked
         WHERE ranked.position = 1
       ) latest ON latest.id = m.id
       WHERE m."recruitmentEventId" = $1 AND m.kind IN ('INTERVIEW_INVITATION', 'ASSESSMENT_REQUEST')`,
      [eventId],
    );
    const applicationStages = await query<{
      applicationId: string;
      previousStatus: ApplicationStatus;
      scheduledStatus: ApplicationStatus;
      currentStatus: ApplicationStatus;
    }>(
      `SELECT event_application.applicationId, event_application.previousStatus, event_application.scheduledStatus,
              ja.status AS currentStatus
       FROM recruitment_event_applications event_application
       JOIN job_applications ja ON ja.id = event_application.applicationId
       WHERE event_application.eventId = $1 FOR UPDATE`,
      [eventId],
    );
    for (const application of applicationStages.rows) {
      if (application.currentStatus !== application.scheduledStatus || application.previousStatus === application.scheduledStatus) continue;
      await query(
        'UPDATE job_applications SET status = $1, "updatedAt" = CURRENT_TIMESTAMP WHERE id = $2',
        [application.previousStatus, application.applicationId],
      );
      await query(
        `INSERT INTO platform_audit_logs (id, "userId", action, "entityType", "entityId", details)
         VALUES ($1, $2, 'APPLICATION_STAGE_UPDATED', 'JobApplication', $3, $4)`,
        [`audit-${randomUUID()}`, actorUserId, application.applicationId, `Stage restored to ${application.previousStatus} after recruitment event ${eventId} was cancelled.`],
      );
    }
    await query(
      `UPDATE recruitment_events SET status = 'CANCELLED', updatedAt = CURRENT_TIMESTAMP
       WHERE id = $1 AND employerId = $2`,
      [eventId, employer.id],
    );
    for (const recipient of messages.rows) {
      await query(
        `INSERT INTO application_messages
          (id, applicationId, senderUserId, recipientUserId, recruitmentEventId, kind, subject, body, dueAt, actionStatus, createdAt)
         VALUES ($1, $2, $3, $4, $5, 'MESSAGE', $6, $7, NULL, 'NONE', CURRENT_TIMESTAMP)`,
        [
          `msg-${randomUUID()}`, recipient.applicationId, actorUserId, recipient.candidateUserId, eventId,
          `Cancelled: ${event.title}`, `The ${event.eventType.toLowerCase()} "${event.title}" has been cancelled by ${employer.companyName}. Please check your application messages for any follow-up.`,
        ],
      );
    }
    await query(
      `UPDATE issued_event_documents SET status = 'REVOKED', revokedAt = CURRENT_TIMESTAMP
       WHERE eventId = $1 AND status = 'VALID'`,
      [eventId],
    );
    await query(
      `INSERT INTO platform_audit_logs (id, "userId", action, "entityType", "entityId", details)
       VALUES ($1, $2, 'RECRUITMENT_EVENT_CANCELLED', 'RecruitmentEvent', $3, $4)`,
      [`audit-${randomUUID()}`, actorUserId, eventId, `Event cancelled and ${messages.rowCount} applicant(s) notified.`],
    );
    return { eventId, recipientCount: messages.rowCount, duplicate: false };
  });
}

export async function getEmployerEventDocument(actorUserId: string, eventId: string, applicationId: string) {
  const result = await db.query<{
    id: string;
    eventId: string;
    applicationId: string;
    documentTitle: string;
    version: number | string;
    documentPdf: Buffer;
    status: string;
  }>(
    `SELECT d.id, d.eventId, d.applicationId, d.documentTitle, d.version, d.documentPdf, d.status
     FROM issued_event_documents d
     JOIN employer_profiles ep ON ep.id = d.employerId
     WHERE ep."userId" = $1 AND d.eventId = $2 AND d.applicationId = $3
     ORDER BY d.version DESC LIMIT 1`,
    [actorUserId, eventId, applicationId],
  );
  return result.rows[0];
}

export async function getAuthorizedEventDocument(actorUserId: string, reference: string) {
  const result = await db.query<{
    id: string;
    documentTitle: string;
    version: number | string;
    documentPdf: Buffer;
    status: string;
    eventStatus: EventStatus;
  }>(
    `SELECT d.id, d.documentTitle, d.version, d.documentPdf, d.status, e.status AS eventStatus
     FROM issued_event_documents d
     JOIN recruitment_events e ON e.id = d.eventId
     JOIN job_applications ja ON ja.id = d.applicationId
     JOIN job_seeker_profiles jsp ON jsp.id = ja."jobSeekerId"
     JOIN employer_profiles ep ON ep.id = d.employerId
     WHERE d.id = $1 AND (jsp."userId" = $2 OR ep."userId" = $2)
     LIMIT 1`,
    [reference, actorUserId],
  );
  return result.rows[0];
}

export async function getPublicEventDocumentVerification(reference: string) {
  const result = await db.query<{
    id: string;
    documentTitle: string;
    version: number | string;
    generatedAt: string | Date;
    documentHash: string;
    documentStatus: string;
    eventStatus: EventStatus;
    eventType: EventType;
    startsAt: string | Date;
    timeZone: string;
    employerName: string;
    documentSnapshot: string | Record<string, unknown>;
  }>(
    `SELECT d.id, d.documentTitle, d.version,
            DATE_FORMAT(d.generatedAt, '%Y-%m-%dT%H:%i:%s.%fZ') AS generatedAt,
            d.documentHash, d.status AS documentStatus, d.documentSnapshot,
            e.status AS eventStatus, e.eventType,
            DATE_FORMAT(e.startsAt, '%Y-%m-%dT%H:%i:%s.%fZ') AS startsAt, e.timeZone,
            ep."companyName" AS employerName
     FROM issued_event_documents d
     JOIN recruitment_events e ON e.id = d.eventId
     JOIN employer_profiles ep ON ep.id = d.employerId
     WHERE d.id = $1 LIMIT 1`,
    [reference],
  );
  const row = result.rows[0];
  if (!row) return null;
  const snapshot = typeof row.documentSnapshot === 'string' ? JSON.parse(row.documentSnapshot) : row.documentSnapshot;
  const storedHash = String(snapshot.documentHash || '');
  const hashPayload = { ...snapshot, documentHash: '' };
  const isIntegrityValid = createHash('sha256').update(JSON.stringify(hashPayload)).digest('hex') === row.documentHash
    && storedHash === row.documentHash;
  return {
    reference: row.id,
    documentTitle: row.documentTitle,
    version: Number(row.version),
    generatedAt: iso(row.generatedAt)!,
    documentHash: row.documentHash,
    status: !isIntegrityValid ? 'INVALID' : row.documentStatus === 'VALID' && row.eventStatus === 'SCHEDULED' ? 'VALID' : row.documentStatus === 'SUPERSEDED' ? 'SUPERSEDED' : 'REVOKED',
    eventType: row.eventType,
    startsAt: iso(row.startsAt)!,
    timeZone: row.timeZone,
    issuerOrganization: row.employerName,
  };
}

export type EventDocumentRecord = Awaited<ReturnType<typeof getEmployerEventDocument>>;
export type { EventInvitationSnapshot };
