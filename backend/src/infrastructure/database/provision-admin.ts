import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import type { PoolConnection } from 'mysql2/promise';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hashPassword } from '../../modules/auth/password-hasher';
import { createMysqlPool } from './connection';

export function normalizeAdminBootstrapEmail(input: string | undefined): string {
  const email = input?.trim().toLowerCase();
  if (!email || email.length > 64 || !/^[a-z0-9._+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(email)) {
    throw new Error('ADMIN_BOOTSTRAP_EMAIL must be a valid email address no longer than 64 characters.');
  }
  return email;
}

export function normalizeAdminBootstrapUsername(input: string | undefined, email: string): string {
  const configuredUsername = input?.trim();
  if (!configuredUsername) return email;
  const username = configuredUsername.toLowerCase();
  if (!/^[a-z0-9][a-z0-9._-]{2,63}$/.test(username)) {
    throw new Error('ADMIN_BOOTSTRAP_USERNAME must be a 3-64 character username using letters, numbers, dots, underscores, or hyphens.');
  }
  return username;
}

export function validateAdminBootstrapPassword(password: string | undefined): asserts password is string {
  if (!password || password.length < 16 || Buffer.byteLength(password, 'utf8') > 1024) {
    throw new Error('ADMIN_BOOTSTRAP_PASSWORD must be at least 16 characters and no more than 1024 UTF-8 bytes.');
  }
}

async function backupAdminRecords(connection: PoolConnection, userId: string): Promise<string> {
  const [userRows] = await connection.execute('SELECT * FROM `users` WHERE `id` = ?', [userId]);
  const [references] = await connection.execute(
    `SELECT TABLE_NAME AS tableName, COLUMN_NAME AS columnName
     FROM information_schema.KEY_COLUMN_USAGE
     WHERE TABLE_SCHEMA = DATABASE()
       AND REFERENCED_TABLE_NAME = 'users'
       AND REFERENCED_COLUMN_NAME = 'id'
     ORDER BY TABLE_NAME, COLUMN_NAME`,
  );
  const relatedRecords: Record<string, unknown[]> = {};

  for (const { tableName, columnName } of references as Array<{ tableName: string; columnName: string }>) {
    const table = tableName.replaceAll('`', '``');
    const column = columnName.replaceAll('`', '``');
    const [rows] = await connection.execute(`SELECT * FROM \`${table}\` WHERE \`${column}\` = ?`, [userId]);
    if ((rows as unknown[]).length > 0) {
      relatedRecords[`${tableName}.${columnName}`] = rows as unknown[];
    }
  }

  const backupDirectory = resolve(process.cwd(), '.admin-backups');
  await mkdir(backupDirectory, { recursive: true });
  const backupPath = resolve(backupDirectory, `admin-${Date.now()}-${randomUUID()}.json`);
  await writeFile(backupPath, JSON.stringify({
    createdAt: new Date().toISOString(),
    user: (userRows as unknown[])[0],
    relatedRecords,
  }, null, 2), { flag: 'wx', mode: 0o600 });
  return backupPath;
}

export async function provisionAdminAccount(
  databaseUrl: string | undefined,
  emailInput: string | undefined,
  usernameInput: string | undefined,
  password: string | undefined,
): Promise<void> {
  if (!databaseUrl) throw new Error('DATABASE_URL is required.');
  const email = normalizeAdminBootstrapEmail(emailInput);
  const username = normalizeAdminBootstrapUsername(usernameInput, email);
  validateAdminBootstrapPassword(password);
  const passwordHash = await hashPassword(password);
  const pool = createMysqlPool(databaseUrl);
  const connection = await pool.getConnection();
  let lockAcquired = false;

  try {
    const [lockResult] = await connection.execute('SELECT GET_LOCK(?, 10) AS acquired', ['skillbridge_admin_provision']);
    if ((lockResult as Array<{ acquired: number | null }>)[0]?.acquired !== 1) {
      throw new Error('Could not acquire the administrator provisioning lock.');
    }
    lockAcquired = true;

    await connection.beginTransaction();
    const [userIds] = await connection.execute('SELECT `id` FROM `users` FOR UPDATE');
    const [matches] = await connection.execute(
      'SELECT `id`, `email`, `username`, `role`, `isActive`, `emailVerified`, `archivedAt` FROM `users` WHERE `role` = ? OR LOWER(`email`) = ? OR LOWER(`username`) = ? FOR UPDATE',
      ['ADMIN', email, username],
    );
    const matchingUsers = matches as Array<{
      id: string;
      email: string;
      username: string | null;
      role: string;
      isActive: boolean;
      emailVerified: boolean;
      archivedAt: Date | string | null;
    }>;
    const conflictingUser = matchingUsers.find((user) => user.role !== 'ADMIN'
      && (user.email.toLowerCase() === email || user.username?.toLowerCase() === username));
    if (conflictingUser) {
      throw new Error('The configured administrator email or username belongs to a non-administrator account; refusing to change ownership.');
    }

    const administrators = matchingUsers.filter((user) => user.role === 'ADMIN');
    if (administrators.length > 1) {
      throw new Error('Multiple administrator accounts exist; refusing to choose or modify one automatically.');
    }

    if (administrators.length === 1) {
      const administrator = administrators[0];
      if (administrator.archivedAt !== null) {
        throw new Error('The existing administrator is archived; refusing to reactivate it automatically.');
      }
      if (administrator.email.toLowerCase() === email
        && administrator.username?.toLowerCase() === username
        && administrator.isActive
        && administrator.emailVerified) {
        await connection.rollback();
        console.log(`Administrator ${username} is already mapped and active; no changes made.`);
        return;
      }
      const backupPath = await backupAdminRecords(connection, administrator.id);
      await connection.execute(
        'UPDATE `users` SET `email` = ?, `username` = ?, `passwordHash` = ?, `isActive` = true, `emailVerified` = true, `emailVerificationMethod` = \'admin_manual\', `emailVerifiedAt` = CURRENT_TIMESTAMP, `updatedAt` = CURRENT_TIMESTAMP WHERE `id` = ?',
        [email, username, passwordHash, administrator.id],
      );
      await connection.execute(
        'INSERT INTO `platform_audit_logs` (`id`, `userId`, `action`, `entityType`, `entityId`, `details`) VALUES (?, ?, ?, ?, ?, ?)',
        [`audit-${randomUUID()}`, administrator.id, 'ADMIN_ACCOUNT_MAPPED', 'User', administrator.id, 'Existing administrator credentials mapped by the protected provisioning command. ID, role, and related records were preserved; account activated and email marked operator-verified.'],
      );
      await connection.commit();
      console.log(`Existing administrator ${administrator.id} mapped to username ${username}; account ID, role, and relationships preserved. Backup: ${backupPath}`);
      return;
    }

    if ((userIds as unknown[]).length > 0) {
      throw new Error('No administrator exists, but the users table is not empty; refusing to create an administrator in a populated database.');
    }

    const userId = `usr-${randomUUID()}`;
    await connection.execute(
      'INSERT INTO `users` (`id`, `email`, `username`, `passwordHash`, `fullName`, `role`, `isActive`, `emailVerified`, `emailVerificationMethod`, `emailVerifiedAt`, `createdAt`, `updatedAt`) VALUES (?, ?, ?, ?, ?, ?, true, true, \'admin_manual\', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)',
      [userId, email, username, passwordHash, 'System Administrator', 'ADMIN'],
    );
    await connection.execute(
      'INSERT INTO `platform_audit_logs` (`id`, `userId`, `action`, `entityType`, `entityId`, `details`) VALUES (?, ?, ?, ?, ?, ?)',
      [`audit-${randomUUID()}`, userId, 'ADMIN_ACCOUNT_PROVISIONED', 'User', userId, 'First administrator created by the protected provisioning command; account activated and email marked operator-verified.'],
    );
    await connection.commit();
    console.log(`First administrator ${username} provisioned active with operator-verified email.`);
  } catch (error) {
    await connection.rollback().catch(() => undefined);
    throw error;
  } finally {
    if (lockAcquired) await connection.execute('SELECT RELEASE_LOCK(?)', ['skillbridge_admin_provision']).catch(() => undefined);
    connection.release();
    await pool.end();
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  provisionAdminAccount(
    process.env.DATABASE_URL,
    process.env.ADMIN_BOOTSTRAP_EMAIL,
    process.env.ADMIN_BOOTSTRAP_USERNAME,
    process.env.ADMIN_BOOTSTRAP_PASSWORD,
  ).catch((error) => {
    const databaseError = error as { code?: string };
    console.error(`Administrator provisioning failed: ${error instanceof Error ? error.message : databaseError.code ?? 'UnknownError'}`);
    process.exitCode = 1;
  });
}
