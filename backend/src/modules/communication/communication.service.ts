import { listCommunicationContacts, listCommunicationInbox, getDirectConversation, sendDirectMessage, sendCommunicationAnnouncement, markAnnouncementRead } from './communication.repository';
import type { CommunicationAudience, CommunicationRole } from './communication.policy';

export const getContacts = (userId: string, role: CommunicationRole, search?: string) => listCommunicationContacts(userId, role, search);
export const getInbox = (userId: string) => listCommunicationInbox(userId);
export const getConversation = (userId: string, role: CommunicationRole, otherUserId: string) => getDirectConversation(userId, role, otherUserId);
export const sendMessage = (userId: string, role: CommunicationRole, recipientUserId: string, body: string, subject?: string) =>
  sendDirectMessage(userId, role, recipientUserId, body, subject);
export const sendAnnouncement = (userId: string, role: CommunicationRole, audience: CommunicationAudience, subject: string, body: string) =>
  sendCommunicationAnnouncement(userId, role, audience, subject, body);
export const markRead = (userId: string, messageId: string) => markAnnouncementRead(userId, messageId);
