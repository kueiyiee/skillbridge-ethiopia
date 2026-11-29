import type { Request, Response } from 'express';
import { MessagingError } from '../messaging/messaging.errors';
import { announcementSchema, contactSearchSchema, directMessageSchema } from './communication.schemas';
import { getContacts, getInbox, getConversation, sendMessage, sendAnnouncement, markRead } from './communication.service';

function actor(req: Request) {
  const role = req.user?.role;
  if (role !== 'ADMIN' && role !== 'EMPLOYER' && role !== 'JOB_SEEKER') {
    throw new MessagingError('This account cannot use platform communication.', 403);
  }
  return { userId: req.user!.userId, role };
}
function handleError(res: Response, error: unknown) {
  if (error instanceof MessagingError) return res.status(error.statusCode).json({ success: false, error: error.message });
  console.error('[communication] Request failed:', error instanceof Error ? error.name : 'UnknownError');
  return res.status(500).json({ success: false, error: 'Internal server error' });
}
export async function contactsController(req: Request, res: Response) {
  try {
    const current = actor(req);
    const parsed = contactSearchSchema.safeParse(req.query);
    if (!parsed.success) return res.status(400).json({ success: false, error: 'Invalid contact search.' });
    return res.set('Cache-Control', 'no-store').json({ success: true, data: await getContacts(current.userId, current.role, parsed.data.q) });
  } catch (error) { return handleError(res, error); }
}
export async function inboxController(req: Request, res: Response) {
  try { const current = actor(req); return res.set('Cache-Control', 'no-store').json({ success: true, data: await getInbox(current.userId) }); }
  catch (error) { return handleError(res, error); }
}
export async function conversationController(req: Request, res: Response) {
  try { const current = actor(req); return res.set('Cache-Control', 'no-store').json({ success: true, data: await getConversation(current.userId, current.role, req.params.userId) }); }
  catch (error) { return handleError(res, error); }
}
export async function sendMessageController(req: Request, res: Response) {
  try {
    const current = actor(req);
    const parsed = directMessageSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ success: false, error: 'Enter a recipient and a message of up to 5,000 characters.' });
    const data = await sendMessage(current.userId, current.role, parsed.data.recipientUserId, parsed.data.body, parsed.data.subject);
    return res.status(201).json({ success: true, data });
  } catch (error) { return handleError(res, error); }
}
export async function announcementController(req: Request, res: Response) {
  try {
    const current = actor(req);
    const parsed = announcementSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ success: false, error: 'Enter a valid audience, subject and message.' });
    const data = await sendAnnouncement(current.userId, current.role, parsed.data.audience, parsed.data.subject, parsed.data.body);
    return res.status(201).json({ success: true, data });
  } catch (error) { return handleError(res, error); }
}
export async function markReadController(req: Request, res: Response) {
  try { const current = actor(req); await markRead(current.userId, req.params.messageId); return res.json({ success: true }); }
  catch (error) { return handleError(res, error); }
}
export function eventsController(req: Request, res: Response) {
  actor(req);
  res.status(200);
  res.set({
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.flushHeaders();
  res.write('event: connected\ndata: {}\n\n');
  const refresh = setInterval(() => {
    if (res.writableEnded) return;
    res.write(`event: refresh\ndata: {"at":"${new Date().toISOString()}"}\n\n`);
  }, 5000);
  const heartbeat = setInterval(() => {
    if (!res.writableEnded) res.write(': keep-alive\n\n');
  }, 20000);
  req.on('close', () => { clearInterval(refresh); clearInterval(heartbeat); });
}
