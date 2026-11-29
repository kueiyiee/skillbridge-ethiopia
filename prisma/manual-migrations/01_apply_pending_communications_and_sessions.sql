-- ============================================================================
-- SKILLBRIDGE ETHIOPIA — APPLY PENDING MYSQL FEATURE MIGRATIONS
-- Run ONLY after 00_mysql_migration_preflight.sql has been reviewed and passed.
-- Database target: the existing SKILLBRIDGE database selected in phpMyAdmin.
--
-- Creates ONLY these feature tables:
--   platform_communications
--   platform_communication_receipts
--   auth_sessions
--
-- Does not drop, truncate, recreate, or overwrite existing application tables.
-- MySQL DDL auto-commits. Take and verify a restorable backup before execution.
-- Supported target: MySQL 8.0.16+ (MySQL 8.4 recommended), InnoDB.
-- Do not run against MariaDB 10.4 or an unverified database.
-- ============================================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 1;

-- Migration: 20261129000100_unified_communications
CREATE TABLE IF NOT EXISTS `platform_communications` (
  `id` VARCHAR(191) NOT NULL,
  `type` ENUM('DIRECT', 'ANNOUNCEMENT') NOT NULL,
  `senderUserId` VARCHAR(191) NOT NULL,
  `recipientUserId` VARCHAR(191) NULL,
  `audience` ENUM('ALL', 'JOB_SEEKER', 'EMPLOYER') NULL,
  `employerScopeUserId` VARCHAR(191) NULL,
  `subject` VARCHAR(191) NULL,
  `body` TEXT NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  INDEX `platform_communications_sender_created_idx` (`senderUserId`, `createdAt`),
  INDEX `platform_communications_recipient_created_idx` (`recipientUserId`, `createdAt`),
  INDEX `platform_communications_type_created_idx` (`type`, `createdAt`),
  INDEX `platform_communications_employer_scope_idx` (`employerScopeUserId`, `createdAt`),
  CONSTRAINT `platform_communications_sender_fkey`
    FOREIGN KEY (`senderUserId`) REFERENCES `users` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `platform_communications_recipient_fkey`
    FOREIGN KEY (`recipientUserId`) REFERENCES `users` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `platform_communications_employer_scope_fkey`
    FOREIGN KEY (`employerScopeUserId`) REFERENCES `users` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `platform_communication_receipts` (
  `messageId` VARCHAR(191) NOT NULL,
  `userId` VARCHAR(191) NOT NULL,
  `readAt` DATETIME(3) NULL,
  PRIMARY KEY (`messageId`, `userId`),
  INDEX `platform_communication_receipts_user_read_idx` (`userId`, `readAt`),
  CONSTRAINT `platform_communication_receipts_message_fkey`
    FOREIGN KEY (`messageId`) REFERENCES `platform_communications` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `platform_communication_receipts_user_fkey`
    FOREIGN KEY (`userId`) REFERENCES `users` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Migration: 20261129000200_auth_session_registry
CREATE TABLE IF NOT EXISTS `auth_sessions` (
  `sessionId` CHAR(36) NOT NULL,
  `userId` VARCHAR(191) NOT NULL,
  `ipAddress` VARCHAR(45) NULL,
  `userAgent` VARCHAR(1024) NOT NULL,
  `browser` VARCHAR(64) NOT NULL,
  `operatingSystem` VARCHAR(64) NOT NULL,
  `deviceType` VARCHAR(16) NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `lastSeenAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `expiresAt` DATETIME(3) NOT NULL,
  `revokedAt` DATETIME(3) NULL,
  PRIMARY KEY (`sessionId`),
  INDEX `auth_sessions_userId_createdAt_idx` (`userId`, `createdAt`),
  INDEX `auth_sessions_userId_revokedAt_expiresAt_idx` (`userId`, `revokedAt`, `expiresAt`),
  INDEX `auth_sessions_expiresAt_idx` (`expiresAt`),
  CONSTRAINT `auth_sessions_userId_fkey`
    FOREIGN KEY (`userId`) REFERENCES `users` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Migration runner registry. The names match backend/src/infrastructure/database/migrate.ts.
CREATE TABLE IF NOT EXISTS `skillbridge_migrations` (
  `migration_name` VARCHAR(191) NOT NULL,
  `applied_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`migration_name`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

INSERT IGNORE INTO `skillbridge_migrations` (`migration_name`)
VALUES
  ('20261129000100_unified_communications'),
  ('20261129000200_auth_session_registry');

-- POST-APPLY VERIFICATION
SELECT
  table_name,
  engine,
  table_collation
FROM information_schema.tables
WHERE table_schema = DATABASE()
  AND table_name IN (
    'platform_communications',
    'platform_communication_receipts',
    'auth_sessions',
    'skillbridge_migrations'
  )
ORDER BY table_name;

SELECT migration_name, applied_at
FROM skillbridge_migrations
WHERE migration_name IN (
  '20261129000100_unified_communications',
  '20261129000200_auth_session_registry'
)
ORDER BY migration_name;

SELECT
  table_name,
  column_name,
  column_type,
  is_nullable
FROM information_schema.columns
WHERE table_schema = DATABASE()
  AND table_name IN (
    'platform_communications',
    'platform_communication_receipts',
    'auth_sessions'
  )
ORDER BY table_name, ordinal_position;

-- END. Keep this SQL file with the deployment records.
