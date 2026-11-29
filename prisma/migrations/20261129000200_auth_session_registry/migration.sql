CREATE TABLE `auth_sessions` (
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
  CONSTRAINT `auth_sessions_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
