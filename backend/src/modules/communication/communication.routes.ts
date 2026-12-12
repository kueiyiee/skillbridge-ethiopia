import { Router } from 'express';
import { authenticateToken } from '../../middleware/auth';
import { createMysqlRateLimitStore } from '../../middleware/create-mysql-rate-limit-store';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { announcementController, contactsController, conversationController, eventsController, inboxController, markReadController, sendMessageController } from './communication.controller';

const router = Router();

type RateLimitIdentityRequest = {
  ip?: string;
  user?: { userId?: string };
};

export function getCommunicationRateLimitKey(req: RateLimitIdentityRequest): string {
  return req.user?.userId ?? (req.ip === undefined ? 'unknown' : ipKeyGenerator(req.ip));
}

const messageLimit = rateLimit({
  store: createMysqlRateLimitStore('mysql-platform-communication:'),
  windowMs: 15 * 60 * 1000,
  limit: 80,
  keyGenerator: getCommunicationRateLimitKey,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { success: false, error: 'Messaging is temporarily rate limited. Please try again later.' },
});
const announcementLimit = rateLimit({
  store: createMysqlRateLimitStore('mysql-platform-announcement:'),
  windowMs: 60 * 60 * 1000,
  limit: 5,
  keyGenerator: getCommunicationRateLimitKey,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { success: false, error: 'Announcements are temporarily rate limited. Please try again later.' },
});

router.use(authenticateToken);
router.get('/contacts', contactsController);
router.get('/inbox', inboxController);
router.get('/events', eventsController);
router.get('/direct/:userId', conversationController);
router.post('/direct', messageLimit, sendMessageController);
router.post('/announcements', announcementLimit, announcementController);
router.patch('/announcements/:messageId/read', markReadController);

export default router;
