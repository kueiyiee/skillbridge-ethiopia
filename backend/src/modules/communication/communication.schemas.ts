import { z } from 'zod';

const messageBody = z.string().trim().min(1).max(5000);
const subject = z.string().trim().max(191).optional();

export const directMessageSchema = z.object({
  recipientUserId: z.string().trim().min(1).max(191),
  body: messageBody,
  subject,
});

export const announcementSchema = z.object({
  audience: z.enum(['ALL', 'JOB_SEEKER', 'EMPLOYER']),
  subject: z.string().trim().min(3).max(191),
  body: messageBody,
});

export const contactSearchSchema = z.object({
  q: z.string().trim().max(100).optional(),
});
