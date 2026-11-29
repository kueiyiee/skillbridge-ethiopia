import { MessagingError } from '../messaging/messaging.errors';

export type CommunicationRole = 'ADMIN' | 'EMPLOYER' | 'JOB_SEEKER';
export type CommunicationAudience = 'ALL' | 'JOB_SEEKER' | 'EMPLOYER';

export function assertCanBroadcast(role: CommunicationRole, audience: CommunicationAudience): void {
  if (role === 'ADMIN') return;
  if (role === 'EMPLOYER' && audience === 'JOB_SEEKER') return;
  throw new MessagingError('Your account is not allowed to send an announcement to this audience.', 403);
}
