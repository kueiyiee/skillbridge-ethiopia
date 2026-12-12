import { z } from 'zod';

const messageBody = z.string().trim().min(1).max(5000);

export const candidateReplySchema = z.object({
  body: messageBody,
});

const employerMessageFields = z.object({
  kind: z.enum(['MESSAGE', 'INFORMATION_REQUEST', 'ASSESSMENT_REQUEST']),
  subject: z.string().trim().max(191).optional(),
  body: messageBody,
});

const supportedBulkPlaceholders = new Set([
  'applicant_name',
  'job_title',
  'organisation_name',
  'organization_name',
]);

function validateBulkPlaceholders(value: string | undefined, context: z.RefinementCtx) {
  if (!value) return;
  const placeholders = value.matchAll(/\{\{\s*([^{}]+?)\s*\}\}/g);
  for (const placeholder of placeholders) {
    const name = placeholder[1].trim().toLowerCase();
    if (!supportedBulkPlaceholders.has(name)) {
      context.addIssue({ code: 'custom', message: `Unsupported message placeholder: {{${name}}}.` });
    }
  }
  const withoutPlaceholders = value.replace(/\{\{\s*[^{}]+?\s*\}\}/g, '');
  if (withoutPlaceholders.includes('{{') || withoutPlaceholders.includes('}}')) {
    context.addIssue({ code: 'custom', message: 'Message placeholders must use the {{placeholder_name}} format.' });
  }
}

export const employerMessageSchema = employerMessageFields;

export const employerBulkMessageSchema = employerMessageFields.extend({
  kind: z.enum(['MESSAGE', 'SHORTLISTED', 'INFORMATION_REQUEST', 'ASSESSMENT_REQUEST']),
  subject: z.string().trim().max(191).optional().superRefine(validateBulkPlaceholders),
  body: messageBody.superRefine(validateBulkPlaceholders),
  requestId: z.string().uuid(),
  applicationIds: z.array(z.string().trim().min(1).max(191)).min(1).max(100),
}).superRefine((message, context) => {
  if (new Set(message.applicationIds).size !== message.applicationIds.length) {
    context.addIssue({ code: 'custom', path: ['applicationIds'], message: 'Each recipient application can appear only once.' });
  }
});

export const invitationResponseSchema = z.object({
  response: z.enum(['ACCEPTED', 'DECLINED']),
});
