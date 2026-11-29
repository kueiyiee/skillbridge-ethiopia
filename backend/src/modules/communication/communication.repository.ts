import { randomUUID } from 'node:crypto';
import { db } from '../../infrastructure/database/drizzle';
import { MessagingError } from '../messaging/messaging.errors';
import { assertCanBroadcast, type CommunicationAudience, type CommunicationRole } from './communication.policy';

type ContactRow = { userId: string; fullName: string; role: CommunicationRole; avatarUrl: string | null };
type DirectMessageRow = {
  id: string; senderUserId: string; recipientUserId: string; senderName: string;
  body: string; subject: string | null; createdAt: string; readAt: string | null;
};
type ThreadRow = {
  userId: string; fullName: string; role: CommunicationRole; avatarUrl: string | null;
  lastMessage: string; lastMessageAt: string; lastMessageSenderId: string; unreadCount: number | string;
};
type AnnouncementRow = {
  id: string; senderUserId: string; senderName: string; senderRole: CommunicationRole;
  audience: CommunicationAudience; subject: string; body: string; createdAt: string; readAt: string | null;
};

export async function listCommunicationContacts(userId: string, role: CommunicationRole, search = ''): Promise<ContactRow[]> {
  const pattern = search ? `%${search.replace(/[\\%_]/g, '\\$&')}%` : '%';
  let sql: string;
  if (role === 'ADMIN') {
    sql = `SELECT u.id AS "userId", u."fullName", u.role, u."avatarUrl"
      FROM users u WHERE u.id <> $1 AND u."isActive" = true AND u."archivedAt" IS NULL
      AND u."fullName" LIKE $2 ORDER BY u."fullName" ASC LIMIT 100`;
  } else if (role === 'EMPLOYER') {
    sql = `SELECT DISTINCT candidate.id AS "userId", candidate."fullName", candidate.role, candidate."avatarUrl"
      FROM job_applications ja
      JOIN jobs j ON j.id = ja."jobId" AND j."archivedAt" IS NULL
      JOIN employer_profiles ep ON ep.id = j."employerId" AND ep."archivedAt" IS NULL AND ep."userId" = $1 AND ep."isApproved" = true
      JOIN job_seeker_profiles jsp ON jsp.id = ja."jobSeekerId"
      JOIN users candidate ON candidate.id = jsp."userId" AND candidate."isActive" = true AND candidate."archivedAt" IS NULL
      WHERE ja."archivedAt" IS NULL AND ja.status NOT IN ('REJECTED', 'WITHDRAWN') AND candidate."fullName" LIKE $2
      UNION
      SELECT u.id AS "userId", u."fullName", u.role, u."avatarUrl" FROM users u
      WHERE u.role = 'ADMIN' AND u."isActive" = true AND u."archivedAt" IS NULL AND u.id <> $1 AND u."fullName" LIKE $2
      ORDER BY "fullName" ASC LIMIT 100`;
  } else {
    sql = `SELECT DISTINCT employer.id AS "userId", employer."fullName", employer.role, employer."avatarUrl"
      FROM job_applications ja
      JOIN job_seeker_profiles jsp ON jsp.id = ja."jobSeekerId" AND jsp."userId" = $1
      JOIN jobs j ON j.id = ja."jobId" AND j."archivedAt" IS NULL
      JOIN employer_profiles ep ON ep.id = j."employerId" AND ep."archivedAt" IS NULL AND ep."isApproved" = true
      JOIN users employer ON employer.id = ep."userId" AND employer."isActive" = true AND employer."archivedAt" IS NULL
      WHERE ja."archivedAt" IS NULL AND employer."fullName" LIKE $2
      UNION
      SELECT u.id AS "userId", u."fullName", u.role, u."avatarUrl" FROM users u
      WHERE u.role = 'ADMIN' AND u."isActive" = true AND u."archivedAt" IS NULL AND u.id <> $1 AND u."fullName" LIKE $2
      ORDER BY "fullName" ASC LIMIT 100`;
  }
  const result = await db.query<ContactRow>(sql, [userId, pattern]);
  return result.rows;
}

export async function assertDirectContactAllowed(
  senderId: string, senderRole: CommunicationRole, recipientId: string,
): Promise<ContactRow> {
  if (senderId === recipientId) throw new MessagingError('You cannot send a message to yourself.', 400);
  let sql: string;
  if (senderRole === 'ADMIN') {
    sql = `SELECT id AS "userId", "fullName", role, "avatarUrl" FROM users WHERE id = $2 AND "isActive" = true AND "archivedAt" IS NULL`;
  } else if (senderRole === 'EMPLOYER') {
    sql = `SELECT candidate.id AS "userId", candidate."fullName", candidate.role, candidate."avatarUrl"
      FROM job_applications ja JOIN jobs j ON j.id = ja."jobId" AND j."archivedAt" IS NULL
      JOIN employer_profiles ep ON ep.id = j."employerId" AND ep."archivedAt" IS NULL AND ep."userId" = $1 AND ep."isApproved" = true
      JOIN job_seeker_profiles jsp ON jsp.id = ja."jobSeekerId"
      JOIN users candidate ON candidate.id = jsp."userId" AND candidate."isActive" = true AND candidate."archivedAt" IS NULL
      WHERE candidate.id = $2 AND ja."archivedAt" IS NULL AND ja.status NOT IN ('REJECTED', 'WITHDRAWN')
      UNION SELECT u.id AS "userId", u."fullName", u.role, u."avatarUrl" FROM users u
      WHERE u.id = $2 AND u.role = 'ADMIN' AND u."isActive" = true AND u."archivedAt" IS NULL LIMIT 1`;
  } else {
    sql = `SELECT employer.id AS "userId", employer."fullName", employer.role, employer."avatarUrl"
      FROM job_applications ja JOIN job_seeker_profiles jsp ON jsp.id = ja."jobSeekerId" AND jsp."userId" = $1
      JOIN jobs j ON j.id = ja."jobId" AND j."archivedAt" IS NULL
      JOIN employer_profiles ep ON ep.id = j."employerId" AND ep."archivedAt" IS NULL AND ep."isApproved" = true
      JOIN users employer ON employer.id = ep."userId" AND employer."isActive" = true AND employer."archivedAt" IS NULL
      WHERE employer.id = $2 AND ja."archivedAt" IS NULL
      UNION SELECT u.id AS "userId", u."fullName", u.role, u."avatarUrl" FROM users u
      WHERE u.id = $2 AND u.role = 'ADMIN' AND u."isActive" = true AND u."archivedAt" IS NULL LIMIT 1`;
  }
  const result = await db.query<ContactRow>(sql, [senderId, recipientId]);
  if (!result.rows[0]) throw new MessagingError('This recipient is not available for your account or relationship.', 403);
  return result.rows[0];
}

export async function listCommunicationInbox(userId: string) {
  const threads = await db.query<ThreadRow>(
    `SELECT peer.id AS "userId", peer."fullName", peer.role, peer."avatarUrl",
      latest.body AS "lastMessage", latest."createdAt" AS "lastMessageAt", latest."senderUserId" AS "lastMessageSenderId",
      (SELECT COUNT(*) FROM platform_communication_receipts unreadReceipt
       JOIN platform_communications unread ON unread.id = unreadReceipt."messageId"
       WHERE unread.type = 'DIRECT' AND unreadReceipt."userId" = $1 AND unreadReceipt."readAt" IS NULL
       AND unread."senderUserId" = peer.id AND unread."recipientUserId" = $1) AS "unreadCount"
     FROM platform_communications latest
     JOIN users peer ON peer.id = CASE WHEN latest."senderUserId" = $1 THEN latest."recipientUserId" ELSE latest."senderUserId" END
     WHERE latest.type = 'DIRECT' AND (latest."senderUserId" = $1 OR latest."recipientUserId" = $1)
       AND latest.id = (
         SELECT recent.id FROM platform_communications recent
         WHERE recent.type = 'DIRECT'
           AND ((recent."senderUserId" = $1 AND recent."recipientUserId" = peer.id)
             OR (recent."senderUserId" = peer.id AND recent."recipientUserId" = $1))
         ORDER BY recent."createdAt" DESC, recent.id DESC LIMIT 1
       )
     ORDER BY latest."createdAt" DESC LIMIT 100`,
    [userId],
  );
  const announcements = await db.query<AnnouncementRow>(
    `SELECT m.id, m."senderUserId", sender."fullName" AS "senderName", sender.role AS "senderRole",
      m.audience, m.subject, m.body, m."createdAt", receipt."readAt"
     FROM platform_communication_receipts receipt
     JOIN platform_communications m ON m.id = receipt."messageId" AND m.type = 'ANNOUNCEMENT'
     JOIN users sender ON sender.id = m."senderUserId"
     WHERE receipt."userId" = $1
     ORDER BY m."createdAt" DESC LIMIT 100`,
    [userId],
  );
  const unread = await db.query<{ count: number | string }>(
    `SELECT COUNT(*) AS count FROM platform_communication_receipts WHERE "userId" = $1 AND "readAt" IS NULL`,
    [userId],
  );
  return {
    threads: threads.rows.map((row) => ({ ...row, unreadCount: Number(row.unreadCount) })),
    announcements: announcements.rows,
    unreadCount: Number(unread.rows[0]?.count ?? 0),
  };
}

export async function getDirectConversation(userId: string, role: CommunicationRole, otherUserId: string) {
  const contact = await assertDirectContactAllowed(userId, role, otherUserId);
  const messages = await db.query<DirectMessageRow>(
    `SELECT m.id, m."senderUserId", m."recipientUserId", sender."fullName" AS "senderName",
      m.body, m.subject, m."createdAt", receipt."readAt"
     FROM platform_communications m
     JOIN users sender ON sender.id = m."senderUserId"
     LEFT JOIN platform_communication_receipts receipt ON receipt."messageId" = m.id AND receipt."userId" = m."recipientUserId"
     WHERE m.type = 'DIRECT'
       AND ((m."senderUserId" = $1 AND m."recipientUserId" = $2)
         OR (m."senderUserId" = $2 AND m."recipientUserId" = $1))
     ORDER BY m."createdAt" DESC LIMIT 100`,
    [userId, otherUserId],
  );
  await db.query(
    `UPDATE platform_communication_receipts receipt
     JOIN platform_communications m ON m.id = receipt."messageId"
     SET receipt."readAt" = CURRENT_TIMESTAMP(3)
     WHERE receipt."userId" = $1 AND receipt."readAt" IS NULL
       AND m.type = 'DIRECT' AND m."senderUserId" = $2 AND m."recipientUserId" = $1`,
    [userId, otherUserId],
  );
  return { contact, messages: messages.rows.reverse() };
}

export async function sendDirectMessage(
  senderId: string, senderRole: CommunicationRole, recipientId: string, body: string, subject?: string,
) {
  await assertDirectContactAllowed(senderId, senderRole, recipientId);
  const id = `comm-${randomUUID()}`;
  await db.transaction(async ({ query }) => {
    await query(
      `INSERT INTO platform_communications
       (id, type, "senderUserId", "recipientUserId", audience, subject, body, "createdAt")
       VALUES ($1, 'DIRECT', $2, $3, NULL, $4, $5, CURRENT_TIMESTAMP(3))`,
      [id, senderId, recipientId, subject?.trim() || null, body.trim()],
    );
    await query(
      `INSERT INTO platform_communication_receipts ("messageId", "userId") VALUES ($1, $2)`,
      [id, recipientId],
    );
  });
  return { id };
}

export async function sendCommunicationAnnouncement(
  senderId: string, senderRole: CommunicationRole, audience: CommunicationAudience, subject: string, body: string,
) {
  assertCanBroadcast(senderRole, audience);
  const id = `comm-${randomUUID()}`;
  return db.transaction(async ({ query }) => {
    await query(
      `INSERT INTO platform_communications
       (id, type, "senderUserId", audience, "employerScopeUserId", subject, body, "createdAt")
       VALUES ($1, 'ANNOUNCEMENT', $2, $3, $4, $5, $6, CURRENT_TIMESTAMP(3))`,
      [id, senderId, audience, senderRole === 'EMPLOYER' ? senderId : null, subject.trim(), body.trim()],
    );
    if (senderRole === 'EMPLOYER') {
      await query(
        `INSERT INTO platform_communication_receipts ("messageId", "userId")
         SELECT DISTINCT $1, candidate.id
         FROM job_applications ja
         JOIN jobs j ON j.id = ja."jobId" AND j."archivedAt" IS NULL
         JOIN employer_profiles ep ON ep.id = j."employerId" AND ep."userId" = $2 AND ep."isApproved" = true
         JOIN job_seeker_profiles jsp ON jsp.id = ja."jobSeekerId"
         JOIN users candidate ON candidate.id = jsp."userId" AND candidate."isActive" = true AND candidate."archivedAt" IS NULL
         WHERE ja."archivedAt" IS NULL AND ja.status NOT IN ('REJECTED', 'WITHDRAWN')`,
        [id, senderId],
      );
    } else {
      const params = audience === 'ALL' ? [id, senderId] : [id, senderId, audience];
      const rolePlaceholder = audience === 'ALL' ? '' : 'AND role = $3';
      await query(
        `INSERT INTO platform_communication_receipts ("messageId", "userId")
         SELECT $1, id FROM users WHERE "isActive" = true AND "archivedAt" IS NULL AND id <> $2 ${rolePlaceholder}`,
        params,
      );
    }
    const count = await query<{ count: number | string }>(
      `SELECT COUNT(*) AS count FROM platform_communication_receipts WHERE "messageId" = $1`,
      [id],
    );
    const recipientCount = Number(count.rows[0]?.count ?? 0);
    if (recipientCount === 0) throw new MessagingError('There are no eligible recipients for this announcement.', 409);
    if (recipientCount > 10000) throw new MessagingError('The audience is too large for a single announcement.', 409);
    return { id, recipientCount };
  });
}

export async function markAnnouncementRead(userId: string, messageId: string): Promise<void> {
  const result = await db.query(
    `UPDATE platform_communication_receipts receipt
     JOIN platform_communications m ON m.id = receipt."messageId"
     SET receipt."readAt" = COALESCE(receipt."readAt", CURRENT_TIMESTAMP(3))
     WHERE receipt."messageId" = $1 AND receipt."userId" = $2 AND m.type = 'ANNOUNCEMENT'`,
    [messageId, userId],
  );
  if (result.rowCount === 0) throw new MessagingError('Announcement not found.', 404);
}
