import type { z } from 'zod';
import type {
  createRecruitmentEventSchema,
  updateRecruitmentEventSchema,
} from './recruitment-events.schemas';

export type CreateRecruitmentEventInput = z.infer<typeof createRecruitmentEventSchema>;

export type UpdateRecruitmentEventInput = z.infer<typeof updateRecruitmentEventSchema>;
