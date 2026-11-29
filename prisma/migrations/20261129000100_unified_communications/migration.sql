CREATE TABLE `platform_communications` (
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
  CONSTRAINT `platform_communications_sender_fkey` FOREIGN KEY (`senderUserId`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `platform_communications_recipient_fkey` FOREIGN KEY (`recipientUserId`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `platform_communications_employer_scope_fkey` FOREIGN KEY (`employerScopeUserId`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `platform_communication_receipts` (
  `messageId` VARCHAR(191) NOT NULL,
  `userId` VARCHAR(191) NOT NULL,
  `readAt` DATETIME(3) NULL,
  PRIMARY KEY (`messageId`, `userId`),
  INDEX `platform_communication_receipts_user_read_idx` (`userId`, `readAt`),
  CONSTRAINT `platform_communication_receipts_message_fkey` FOREIGN KEY (`messageId`) REFERENCES `platform_communications` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `platform_communication_receipts_user_fkey` FOREIGN KEY (`userId`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
