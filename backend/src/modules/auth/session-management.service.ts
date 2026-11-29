import { randomUUID } from 'node:crypto';
import type { Request } from 'express';
import { db } from '../../infrastructure/database/drizzle';
import { verifyToken } from './auth.tokens';
import type { AuthActor } from './auth.types';

type SessionMetadata = {
  browser: string;
  operatingSystem: string;
  deviceType: 'MOBILE' | 'TABLET' | 'DESKTOP' | 'UNKNOWN';
};

export function describeUserAgent(value: string): SessionMetadata {
  const ua = value.toLowerCase();
  const browser = /edg\//.test(ua) ? 'Microsoft Edge'
    : /opr\//.test(ua) ? 'Opera'
    : /firefox\//.test(ua) ? 'Firefox'
    : /chrome\//.test(ua) && !/chromium/.test(ua) ? 'Google Chrome'
    : /safari\//.test(ua) && !/chrome\//.test(ua) ? 'Safari'
    : /chromium/.test(ua) ? 'Chromium' : 'Unknown browser';
  const operatingSystem = /windows/.test(ua) ? 'Windows'
    : /android/.test(ua) ? 'Android'
    : /iphone|ipad|ipod/.test(ua) ? 'iOS'
    : /mac os|macintosh/.test(ua) ? 'macOS'
    : /linux/.test(ua) ? 'Linux' : 'Unknown OS';
  const deviceType = /ipad|tablet/.test(ua) ? 'TABLET'
    : /mobile|iphone|ipod|android/.test(ua) ? 'MOBILE'
    : ua ? 'DESKTOP' : 'UNKNOWN';
  return { browser, operatingSystem, deviceType };
}

function timestamp(value: Date | string): number {
  return value instanceof Date ? value.getTime() : Date.parse(value);
}

export function privacySafeIp(ip: string): string {
  if (!ip) return 'Not available';
  const normalized = ip.replace(/^::ffff:/i, '');
  if (normalized.includes('.')) {
    const parts = normalized.split('.');
    return parts.length === 4 ? `${parts[0]}.${parts[1]}.${parts[2]}.x` : 'Not available';
  }
  const prefix = normalized.split('::')[0].split(':').filter(Boolean).slice(0, 3);
  return prefix.length ? `${prefix.join(':')}::/48` : '::/48';
}

function clientIp(req: Request): string {
  return req.ip || req.socket.remoteAddress || '';
}

export async function recordFailedLoginAttempt(req: Request): Promise<void> {
  const userAgent = String(req.get('user-agent') || '').slice(0, 1024);
  const metadata = describeUserAgent(userAgent);
  await db.query(
    `INSERT INTO platform_audit_logs (id, userId, action, entityType, entityId, details)
     VALUES ($1, NULL, 'AUTH_LOGIN_FAILED', 'Authentication', NULL, $2)`,
    [`audit-${randomUUID()}`, `Failed sign-in attempt from ${metadata.browser} on ${metadata.operatingSystem} (${metadata.deviceType}); IP ${privacySafeIp(clientIp(req))}.`]
  );
}

export async function recordAuthenticatedSession(token: string, req: Request): Promise<void> {
  const actor = verifyToken(token);
  if (!actor.sessionId || !actor.sessionExpiresAt) throw new Error('Issued token has no session identity.');
  const userAgent = String(req.get('user-agent') || '').slice(0, 1024);
  const metadata = describeUserAgent(userAgent);
  await db.transaction(async ({ query }) => {
    await query(
      `INSERT INTO auth_sessions
       (sessionId, userId, ipAddress, userAgent, browser, operatingSystem, deviceType, createdAt, lastSeenAt, expiresAt)
       VALUES ($1, $2, $3, $4, $5, $6, $7, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, FROM_UNIXTIME($8))
       ON DUPLICATE KEY UPDATE lastSeenAt = CURRENT_TIMESTAMP`,
      [actor.sessionId, actor.userId, clientIp(req).slice(0, 45), userAgent, metadata.browser, metadata.operatingSystem, metadata.deviceType, actor.sessionExpiresAt]
    );
    await query(
      `INSERT INTO platform_audit_logs (id, userId, action, entityType, entityId, details)
       VALUES ($1, $2, 'AUTH_LOGIN_SUCCESS', 'AuthSession', $3, $4)`,
      [`audit-${randomUUID()}`, actor.userId, actor.sessionId, `Successful sign-in: ${metadata.browser} on ${metadata.operatingSystem} (${metadata.deviceType}); IP ${privacySafeIp(clientIp(req))}.`]
    );
  });
}

export async function listAccountSessions(actor: AuthActor) {
  const result = await db.query<{
    sessionId: string; browser: string; operatingSystem: string; deviceType: string;
    ipAddress: string | null; createdAt: Date | string; lastSeenAt: Date | string;
    expiresAt: Date | string; revokedAt: Date | string | null;
  }>(
    `SELECT sessionId, browser, operatingSystem, deviceType, ipAddress, createdAt, lastSeenAt, expiresAt, revokedAt
     FROM auth_sessions WHERE userId = $1 ORDER BY createdAt DESC LIMIT 100`,
    [actor.userId]
  );
  return result.rows.map((row) => ({
    id: row.sessionId,
    browser: row.browser,
    operatingSystem: row.operatingSystem,
    deviceType: row.deviceType,
    ipAddress: privacySafeIp(row.ipAddress || ''),
    createdAt: row.createdAt,
    lastSeenAt: row.lastSeenAt,
    expiresAt: row.expiresAt,
    isCurrent: row.sessionId === actor.sessionId,
    status: row.revokedAt ? 'REVOKED' : timestamp(row.expiresAt) <= Date.now() ? 'EXPIRED' : 'ACTIVE',
    revokedAt: row.revokedAt,
  }));
}

export async function revokeAccountSession(actor: AuthActor, sessionId: string): Promise<boolean> {
  return db.transaction(async ({ query }) => {
    const selected = await query<{ sessionId: string; expiresAt: Date | string; revokedAt: Date | string | null }>(
      'SELECT sessionId, expiresAt, revokedAt FROM auth_sessions WHERE sessionId = $1 AND userId = $2 FOR UPDATE',
      [sessionId, actor.userId]
    );
    const session = selected.rows[0];
    if (!session || session.revokedAt || timestamp(session.expiresAt) <= Date.now()) return false;
    const expiry = Math.floor(timestamp(session.expiresAt) / 1000);
    await query(
      'INSERT INTO auth_token_revocations (tokenId, expiresAt) VALUES ($1, FROM_UNIXTIME($2)) ON DUPLICATE KEY UPDATE tokenId = VALUES(tokenId)',
      [sessionId, expiry]
    );
    await query('UPDATE auth_sessions SET revokedAt = CURRENT_TIMESTAMP WHERE sessionId = $1 AND userId = $2', [sessionId, actor.userId]);
    await query(
      `INSERT INTO platform_audit_logs (id, userId, action, entityType, entityId, details)
       VALUES ($1, $2, 'AUTH_SESSION_REVOKED', 'AuthSession', $3, $4)`,
      [`audit-${randomUUID()}`, actor.userId, sessionId, sessionId === actor.sessionId ? 'User signed out this session.' : 'User remotely signed out another device session.']
    );
    return true;
  });
}

export async function revokeOtherAccountSessions(actor: AuthActor): Promise<number> {
  if (!actor.sessionId) throw new Error('Current session identity is unavailable.');
  return db.transaction(async ({ query }) => {
    const selected = await query<{ sessionId: string; expiresAt: Date | string }>(
      `SELECT sessionId, expiresAt FROM auth_sessions
       WHERE userId = $1 AND sessionId <> $2 AND revokedAt IS NULL AND expiresAt > CURRENT_TIMESTAMP FOR UPDATE`,
      [actor.userId, actor.sessionId]
    );
    for (const session of selected.rows) {
      await query(
        'INSERT INTO auth_token_revocations (tokenId, expiresAt) VALUES ($1, $2) ON DUPLICATE KEY UPDATE tokenId = VALUES(tokenId)',
        [session.sessionId, session.expiresAt]
      );
      await query('UPDATE auth_sessions SET revokedAt = CURRENT_TIMESTAMP WHERE sessionId = $1', [session.sessionId]);
    }
    await query(
      `INSERT INTO platform_audit_logs (id, userId, action, entityType, entityId, details)
       VALUES ($1, $2, 'AUTH_OTHER_SESSIONS_REVOKED', 'User', $2, $3)`,
      [`audit-${randomUUID()}`, actor.userId, `Signed out ${selected.rows.length} other active device session(s).`]
    );
    return selected.rows.length;
  });
}

export async function revokeAllAccountSessions(actor: AuthActor): Promise<number> {
  return db.transaction(async ({ query }) => {
    const selected = await query<{ sessionId: string; expiresAt: Date | string }>(
      'SELECT sessionId, expiresAt FROM auth_sessions WHERE userId = $1 AND revokedAt IS NULL AND expiresAt > CURRENT_TIMESTAMP FOR UPDATE',
      [actor.userId]
    );
    for (const session of selected.rows) {
      await query(
        'INSERT INTO auth_token_revocations (tokenId, expiresAt) VALUES ($1, $2) ON DUPLICATE KEY UPDATE tokenId = VALUES(tokenId)',
        [session.sessionId, session.expiresAt]
      );
    }
    await query('UPDATE auth_sessions SET revokedAt = CURRENT_TIMESTAMP WHERE userId = $1 AND revokedAt IS NULL', [actor.userId]);
    await query('UPDATE users SET authVersion = authVersion + 1, updatedAt = CURRENT_TIMESTAMP WHERE id = $1', [actor.userId]);
    await query(
      `INSERT INTO platform_audit_logs (id, userId, action, entityType, entityId, details)
       VALUES ($1, $2, 'AUTH_ALL_SESSIONS_REVOKED', 'User', $2, $3)`,
      [`audit-${randomUUID()}`, actor.userId, `Signed out everywhere; invalidated ${selected.rows.length} recorded session(s), including sessions issued before device tracking.`]
    );
    return selected.rows.length;
  });
}

export async function recordSessionActivity(actor: AuthActor): Promise<void> {
  if (!actor.sessionId) return;
  await db.query(
    `UPDATE auth_sessions SET lastSeenAt = CURRENT_TIMESTAMP
     WHERE sessionId = $1 AND userId = $2 AND revokedAt IS NULL
       AND lastSeenAt < DATE_SUB(CURRENT_TIMESTAMP, INTERVAL 5 MINUTE)`,
    [actor.sessionId, actor.userId]
  );
}

export async function listPlatformSessionActivity(limit = 100) {
  const boundedLimit = Math.max(1, Math.min(250, Math.floor(limit)));
  const result = await db.query<{
    sessionId: string; userId: string; fullName: string; email: string; role: string;
    browser: string; operatingSystem: string; deviceType: string; ipAddress: string | null;
    createdAt: Date | string; lastSeenAt: Date | string; expiresAt: Date | string; revokedAt: Date | string | null;
  }>(
    `SELECT s.sessionId, s.userId, u.fullName, u.email, u.role, s.browser, s.operatingSystem, s.deviceType,
       s.ipAddress, s.createdAt, s.lastSeenAt, s.expiresAt, s.revokedAt
     FROM auth_sessions s JOIN users u ON u.id = s.userId
     ORDER BY s.createdAt DESC LIMIT ${boundedLimit}`
  );
  return result.rows.map((row) => ({
    userId: row.userId, fullName: row.fullName, email: row.email, role: row.role,
    browser: row.browser, operatingSystem: row.operatingSystem, deviceType: row.deviceType,
    ipAddress: privacySafeIp(row.ipAddress || ''), createdAt: row.createdAt, lastSeenAt: row.lastSeenAt,
    status: row.revokedAt ? 'REVOKED' : timestamp(row.expiresAt) <= Date.now() ? 'EXPIRED' : 'ACTIVE',
  }));
}
