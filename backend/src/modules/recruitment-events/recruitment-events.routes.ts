import { Router } from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { authenticateToken, requireRole } from '../../middleware/auth';
import { createMysqlRateLimitStore } from '../../middleware/create-mysql-rate-limit-store';
import { requireVerifiedEmployer } from '../../middleware/verified-employer';
import {
  cancelRecruitmentEventController,
  createRecruitmentEventController,
  downloadEventDocumentController,
  getRecruitmentEventAnalyticsController,
  listRecruitmentEventsController,
  updateRecruitmentEventController,
  verifyEventDocumentController,
} from './recruitment-events.controller';

const router = Router();
const verifyInvitationLimit = rateLimit({
  store: createMysqlRateLimitStore('mysql-event-document-verification:'),
  windowMs: 15 * 60 * 1000,
  limit: 40,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { success: false, error: 'Too many invitation verification requests. Please try again later.' },
});
const eventMutationLimit = rateLimit({
  store: createMysqlRateLimitStore('mysql-recruitment-event-mutation:'),
  windowMs: 60 * 60 * 1000,
  limit: 10,
  keyGenerator: (req) => req.user?.userId ?? ipKeyGenerator(req.ip ?? 'unknown'),
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { success: false, error: 'Too many event changes. Please try again later.' },
});

router.get('/documents/:reference/verification', verifyInvitationLimit, verifyEventDocumentController);
router.get('/documents/:reference/download', authenticateToken, requireRole('EMPLOYER', 'JOB_SEEKER'), downloadEventDocumentController);

router.use('/me', authenticateToken, requireRole('EMPLOYER'), requireVerifiedEmployer);
router.get('/me/analytics', getRecruitmentEventAnalyticsController);
router.get('/me', listRecruitmentEventsController);
router.post('/me', eventMutationLimit, createRecruitmentEventController);
router.patch('/me/:eventId', eventMutationLimit, updateRecruitmentEventController);
router.post('/me/:eventId/cancel', eventMutationLimit, cancelRecruitmentEventController);

export default router;
