CREATE TABLE `recruitment_events` (
  `id` VARCHAR(191) NOT NULL,
  `employerId` VARCHAR(191) NOT NULL,
  `createdByUserId` VARCHAR(191) NOT NULL,
  `requestId` CHAR(36) NOT NULL,
  `requestHash` CHAR(64) NOT NULL,
  `lastMutationId` CHAR(36) NULL,
  `lastMutationHash` CHAR(64) NULL,
  `eventType` ENUM('INTERVIEW', 'EXAMINATION') NOT NULL,
  `title` VARCHAR(191) NOT NULL,
  `startsAt` DATETIME(3) NOT NULL,
  `endsAt` DATETIME(3) NULL,
  `timeZone` VARCHAR(64) NOT NULL DEFAULT 'Africa/Addis_Ababa',
  `location` VARCHAR(500) NULL,
  `instructions` TEXT NULL,
  `status` ENUM('SCHEDULED', 'CANCELLED') NOT NULL DEFAULT 'SCHEDULED',
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE INDEX `recruitment_events_creator_request_key` (`createdByUserId`, `requestId`),
  INDEX `recruitment_events_employerId_startsAt_idx` (`employerId`, `startsAt`),
  INDEX `recruitment_events_employerId_status_startsAt_idx` (`employerId`, `status`, `startsAt`),
  CONSTRAINT `recruitment_events_employerId_fkey`
    FOREIGN KEY (`employerId`) REFERENCES `employer_profiles` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `recruitment_events_createdByUserId_fkey`
    FOREIGN KEY (`createdByUserId`) REFERENCES `users` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `recruitment_event_applications` (
  `eventId` VARCHAR(191) NOT NULL,
  `applicationId` VARCHAR(191) NOT NULL,
  `previousStatus` ENUM('APPLIED', 'SCREENING', 'SHORTLISTED', 'TECHNICAL_ASSESSMENT', 'INTERVIEW_SCHEDULED', 'OFFERED', 'HIRED', 'REJECTED', 'WITHDRAWN') NOT NULL,
  `scheduledStatus` ENUM('APPLIED', 'SCREENING', 'SHORTLISTED', 'TECHNICAL_ASSESSMENT', 'INTERVIEW_SCHEDULED', 'OFFERED', 'HIRED', 'REJECTED', 'WITHDRAWN') NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`eventId`, `applicationId`),
  INDEX `recruitment_event_applications_applicationId_idx` (`applicationId`),
  CONSTRAINT `recruitment_event_applications_eventId_fkey`
    FOREIGN KEY (`eventId`) REFERENCES `recruitment_events` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `recruitment_event_applications_applicationId_fkey`
    FOREIGN KEY (`applicationId`) REFERENCES `job_applications` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `application_messages`
  ADD COLUMN `recruitmentEventId` VARCHAR(191) NULL,
  ADD INDEX `application_messages_recruitmentEventId_applicationId_idx` (`recruitmentEventId`, `applicationId`),
  ADD CONSTRAINT `application_messages_recruitmentEventId_fkey`
    FOREIGN KEY (`recruitmentEventId`) REFERENCES `recruitment_events` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE `issued_event_documents` (
  `id` VARCHAR(32) NOT NULL,
  `eventId` VARCHAR(191) NOT NULL,
  `applicationId` VARCHAR(191) NOT NULL,
  `employerId` VARCHAR(191) NOT NULL,
  `issuerUserId` VARCHAR(191) NOT NULL,
  `version` INT UNSIGNED NOT NULL DEFAULT 1,
  `documentTitle` VARCHAR(191) NOT NULL,
  `generatedAt` DATETIME(3) NOT NULL,
  `documentSnapshot` JSON NOT NULL,
  `documentHash` CHAR(64) NOT NULL,
  `documentPdf` LONGBLOB NOT NULL,
  `status` ENUM('VALID', 'SUPERSEDED', 'REVOKED') NOT NULL DEFAULT 'VALID',
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `revokedAt` DATETIME(3) NULL,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `issued_event_documents_event_application_version_key` (`eventId`, `applicationId`, `version`),
  INDEX `issued_event_documents_employerId_createdAt_idx` (`employerId`, `createdAt`),
  INDEX `issued_event_documents_eventId_applicationId_idx` (`eventId`, `applicationId`),
  CONSTRAINT `issued_event_documents_eventId_fkey`
    FOREIGN KEY (`eventId`) REFERENCES `recruitment_events` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `issued_event_documents_applicationId_fkey`
    FOREIGN KEY (`applicationId`) REFERENCES `job_applications` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `issued_event_documents_employerId_fkey`
    FOREIGN KEY (`employerId`) REFERENCES `employer_profiles` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `issued_event_documents_issuerUserId_fkey`
    FOREIGN KEY (`issuerUserId`) REFERENCES `users` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `application_messages`
  ADD COLUMN `eventDocumentId` VARCHAR(32) NULL,
  ADD INDEX `application_messages_eventDocumentId_idx` (`eventDocumentId`),
  ADD CONSTRAINT `application_messages_eventDocumentId_fkey`
    FOREIGN KEY (`eventDocumentId`) REFERENCES `issued_event_documents` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
