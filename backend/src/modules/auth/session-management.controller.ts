import type { Request, Response } from 'express';
import { z } from 'zod';
import { listAccountSessions, listPlatformSessionActivity, revokeAccountSession, revokeAllAccountSessions, revokeOtherAccountSessions } from './session-management.service';

const sessionIdSchema = z.string().uuid();

function fail(res: Response, error: unknown) {
  console.error('[auth-sessions] Request failed:', error instanceof Error ? error.name : 'UnknownError');
  return res.status(500).json({ success: false, error: 'Session management is temporarily unavailable.' });
}

export async function listMySessionsController(req: Request, res: Response) {
  try {
    const sessions = await listAccountSessions(req.user!);
    return res.set('Cache-Control', 'no-store').json({ success: true, data: sessions });
  } catch (error) { return fail(res, error); }
}

export async function revokeMySessionController(req: Request, res: Response) {
  const parsed = sessionIdSchema.safeParse(req.params.sessionId);
  if (!parsed.success) return res.status(400).json({ success: false, error: 'Invalid session identifier.' });
  try {
    const revoked = await revokeAccountSession(req.user!, parsed.data);
    if (!revoked) return res.status(404).json({ success: false, error: 'Active session not found.' });
    return res.set('Cache-Control', 'no-store').json({ success: true, message: 'Session revoked.' });
  } catch (error) { return fail(res, error); }
}

export async function revokeOtherSessionsController(req: Request, res: Response) {
  try {
    const revokedCount = await revokeOtherAccountSessions(req.user!);
    return res.set('Cache-Control', 'no-store').json({ success: true, data: { revokedCount } });
  } catch (error) { return fail(res, error); }
}

export async function revokeAllSessionsController(req: Request, res: Response) {
  try {
    const revokedCount = await revokeAllAccountSessions(req.user!);
    return res.set('Cache-Control', 'no-store').json({ success: true, data: { revokedCount } });
  } catch (error) { return fail(res, error); }
}

export async function listPlatformSessionActivityController(req: Request, res: Response) {
  const parsed = z.coerce.number().int().min(1).max(250).default(100).safeParse(req.query.limit);
  if (!parsed.success) return res.status(400).json({ success: false, error: 'Invalid report limit.' });
  try {
    const sessions = await listPlatformSessionActivity(parsed.data);
    return res.set('Cache-Control', 'no-store').json({ success: true, data: sessions });
  } catch (error) { return fail(res, error); }
}
