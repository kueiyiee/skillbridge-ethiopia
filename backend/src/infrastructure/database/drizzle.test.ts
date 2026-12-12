import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import test from 'node:test';
import { applicationTables, identifyDatabaseEngine, prepareMysqlQuery } from './drizzle';
import { assertSupportedDatabaseVersion, expectedMigrationNames } from './migrate';

test('prepares MySQL identifiers and repeated numbered parameters', () => {
  const prepared = prepareMysqlQuery(
    'SELECT "fullName" FROM users WHERE id = $1 OR "email" = $1 AND role = $2',
    ['user-1', 'ADMIN'],
  );

  assert.equal(
    prepared.sql,
    'SELECT `fullName` FROM users WHERE id = ? OR `email` = ? AND role = ?',
  );
  assert.deepEqual(prepared.params, ['user-1', 'user-1', 'ADMIN']);
});

test('rejects SQL that references an unavailable parameter', () => {
  assert.throws(
    () => prepareMysqlQuery('SELECT id FROM users WHERE id = $2', ['user-1']),
    /missing parameter \$2/,
  );
});

test('identifies the actual MySQL-compatible database engine', () => {
  assert.equal(identifyDatabaseEngine('10.4.32-MariaDB'), 'MariaDB');
  assert.equal(identifyDatabaseEngine('8.4.0'), 'MySQL');
});

test('accepts supported MySQL and MariaDB releases and rejects unsupported versions', () => {
  assert.doesNotThrow(() => assertSupportedDatabaseVersion('8.0.16'));
  assert.doesNotThrow(() => assertSupportedDatabaseVersion('10.11.19-MariaDB'));
  assert.throws(() => assertSupportedDatabaseVersion('10.4.32-MariaDB'), /MariaDB 10\.11\+/);
  assert.throws(() => assertSupportedDatabaseVersion('8.0.15'), /MySQL 8\.0\.16\+/);
});

test('runtime health inventory covers every table created by the registered migrations', async () => {
  const migrationRoot = new URL('../../../../prisma/migrations/', import.meta.url);
  const createdTables = new Set<string>();
  for (const migrationName of expectedMigrationNames) {
    const sql = await readFile(new URL(`${migrationName}/migration.sql`, migrationRoot), 'utf8');
    for (const [, tableName] of sql.matchAll(/CREATE TABLE `([^`]+)`/g)) createdTables.add(tableName);
  }
  assert.deepEqual([...applicationTables].sort(), [...createdTables].sort());
});

test('recent migrations preserve security and feature ordering', () => {
  assert.deepEqual(expectedMigrationNames.slice(-14), [
    '20261022000200_email_otp_verification',
    '20261023000100_shared_login_rate_limits',
    '20261023000200_admin_email_verification',
    '20261023000300_employer_verification_documents',
    '20261023000400_password_reset_security',
    '20261023000500_email_verification_evidence',
    '20261025000100_application_messaging',
    '20261025000200_employer_recruitment_workflow',
    '20261026000100_candidate_skill_assessments',
    '20261112000100_verified_report_registry',
    '20261112000200_authenticator_mfa',
    '20261129000100_unified_communications',
    '20261129000200_auth_session_registry',
    '20261212000100_integrated_recruitment_events',
  ]);
});

test('candidate skill assessment migration persists questions and attempt responses', async () => {
  const migrationName = '20261026000100_candidate_skill_assessments';
  assert.ok(expectedMigrationNames.includes(migrationName));
  const migrationSql = await readFile(
    new URL(`../../../../prisma/migrations/${migrationName}/migration.sql`, import.meta.url),
    'utf8',
  );
  assert.match(migrationSql, /ALTER TABLE `job_seeker_skills`[\s\S]*ADD COLUMN `updatedAt`/);
  assert.match(migrationSql, /CREATE TABLE `skill_assessment_questions`/);
  assert.match(migrationSql, /CREATE TABLE `skill_assessment_responses`/);
  assert.match(migrationSql, /FOREIGN KEY \(`assessmentId`\) REFERENCES `skill_assessments`/);
  assert.match(migrationSql, /UNIQUE INDEX `skill_assessment_responses_assessmentId_questionId_key`/);
});

test('email verification evidence migration adds a nullable timestamp without rewriting existing accounts', async () => {
  const migrationName = '20261023000500_email_verification_evidence';
  assert.ok(expectedMigrationNames.includes(migrationName));
  const migrationSql = await readFile(
    new URL(`../../../../prisma/migrations/${migrationName}/migration.sql`, import.meta.url),
    'utf8',
  );
  assert.match(migrationSql, /ADD COLUMN `emailVerifiedAt` DATETIME\(3\) NULL/);
  assert.match(migrationSql, /MODIFY COLUMN `emailVerified` BOOLEAN NOT NULL DEFAULT false/);
  assert.doesNotMatch(migrationSql, /UPDATE\s+`users`/i);
});

test('registered password reset migration adds the auth version required by login', async () => {
  const migrationName = '20261023000400_password_reset_security';
  assert.ok(expectedMigrationNames.includes(migrationName));

  const migrationSql = await readFile(
    new URL(`../../../../prisma/migrations/${migrationName}/migration.sql`, import.meta.url),
    'utf8',
  );
  assert.match(migrationSql, /ALTER TABLE `users`\s+ADD COLUMN `authVersion` INT UNSIGNED NOT NULL DEFAULT 0;/);
  assert.match(migrationSql, /CREATE TABLE `password_reset_challenges`/);
});

test('registered application messaging migration stores scoped, readable conversations', async () => {
  const migrationName = '20261025000100_application_messaging';
  assert.equal(expectedMigrationNames.at(-8), migrationName);

  const migrationSql = await readFile(
    new URL(`../../../../prisma/migrations/${migrationName}/migration.sql`, import.meta.url),
    'utf8',
  );
  assert.match(migrationSql, /CREATE TABLE `application_messages`/);
  assert.match(migrationSql, /`applicationId` VARCHAR\(191\) NOT NULL/);
  assert.match(migrationSql, /`recipientUserId` VARCHAR\(191\) NOT NULL/);
  assert.match(migrationSql, /`readAt` DATETIME\(3\) NULL/);
  assert.match(migrationSql, /INTERVIEW_INVITATION/);
  assert.match(migrationSql, /FOREIGN KEY \(`applicationId`\) REFERENCES `job_applications`/);
});

test('registered recruitment workflow migration adds shortlist/hired stages and private, idempotent batch delivery', async () => {
  const migrationName = '20261025000200_employer_recruitment_workflow';
  assert.equal(expectedMigrationNames.at(-7), migrationName);
  const migrationSql = await readFile(
    new URL(`../../../../prisma/migrations/${migrationName}/migration.sql`, import.meta.url),
    'utf8',
  );
  assert.match(migrationSql, /'SHORTLISTED'/);
  assert.match(migrationSql, /'HIRED'/);
  assert.match(migrationSql, /CREATE TABLE `employer_message_batches`/);
  assert.match(migrationSql, /application_messages_deliveryBatchId_applicationId_key/);
  assert.match(migrationSql, /FOREIGN KEY \(`deliveryBatchId`\) REFERENCES `employer_message_batches`/);
});
test('registered unified communication migration stores role-based messages and per-user receipts', async () => {
  const migrationName = '20261129000100_unified_communications';
  assert.equal(expectedMigrationNames.at(-3), migrationName);
  const migrationSql = await readFile(
    new URL(`../../../../prisma/migrations/${migrationName}/migration.sql`, import.meta.url),
    'utf8',
  );
  assert.match(migrationSql, /CREATE TABLE `platform_communications`/);
  assert.match(migrationSql, /ENUM\('DIRECT', 'ANNOUNCEMENT'\)/);
  assert.match(migrationSql, /CREATE TABLE `platform_communication_receipts`/);
  assert.match(migrationSql, /PRIMARY KEY \(`messageId`, `userId`\)/);
  assert.match(migrationSql, /FOREIGN KEY \(`userId`\) REFERENCES `users`/);
});

test('registered auth session migration persists device metadata and supports remote revocation', async () => {
  const migrationName = '20261129000200_auth_session_registry';
  assert.equal(expectedMigrationNames.at(-2), migrationName);
  const migrationSql = await readFile(
    new URL(`../../../../prisma/migrations/${migrationName}/migration.sql`, import.meta.url),
    'utf8',
  );
  assert.match(migrationSql, /CREATE TABLE `auth_sessions`/);
  assert.match(migrationSql, /`sessionId` CHAR\(36\) NOT NULL/);
  assert.match(migrationSql, /`browser` VARCHAR\(64\) NOT NULL/);
  assert.match(migrationSql, /`operatingSystem` VARCHAR\(64\) NOT NULL/);
  assert.match(migrationSql, /`deviceType` VARCHAR\(16\) NOT NULL/);
  assert.match(migrationSql, /FOREIGN KEY \(`userId`\) REFERENCES `users`/);
});
