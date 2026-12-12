import { z } from 'zod';

const futureDateTime = z.string().datetime({ offset: true }).refine(
  (value) => new Date(value).getTime() > Date.now(),
  'Event must be scheduled in the future.',
);

const recruitmentEventFields = z.object({
  requestId: z.string().uuid(),
  eventType: z.enum(['INTERVIEW', 'EXAMINATION']),
  title: z.string().trim().min(3).max(191),
  startsAt: futureDateTime,
  endsAt: z.string().datetime({ offset: true }).optional(),
  timeZone: z.string().trim().min(1).max(64).default('Africa/Addis_Ababa').refine((value) => {
    try {
      new Intl.DateTimeFormat('en', { timeZone: value });
      return true;
    } catch {
      return false;
    }
  }, 'Choose a supported time zone.'),
  location: z.string().trim().max(500).optional(),
  instructions: z.string().trim().max(5000).optional(),
  applicationIds: z.array(z.string().trim().min(1).max(191)).min(1).max(30),
});

function validateEventWindow(event: { startsAt: string; endsAt?: string }, context: z.RefinementCtx) {
  if (event.endsAt && new Date(event.endsAt).getTime() <= new Date(event.startsAt).getTime()) {
    context.addIssue({ code: 'custom', path: ['endsAt'], message: 'The event end must be after its start.' });
  }
}

export const createRecruitmentEventSchema = recruitmentEventFields.superRefine((event, context) => {
  if (new Set(event.applicationIds).size !== event.applicationIds.length) {
    context.addIssue({ code: 'custom', path: ['applicationIds'], message: 'Each application can only be selected once.' });
  }
  validateEventWindow(event, context);
});

export const updateRecruitmentEventSchema = recruitmentEventFields.omit({
  eventType: true,
  applicationIds: true,
}).superRefine(validateEventWindow);
