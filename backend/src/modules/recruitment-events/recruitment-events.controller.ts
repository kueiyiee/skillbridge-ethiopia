import type { Request, Response } from 'express';
import { EmployerError } from '../employers/employers.errors';
import { RecruitmentEventError } from './recruitment-events.errors';
import {
  cancelRecruitmentEvent,
  createRecruitmentEvent,
  getRecruitmentEventAnalytics,
  getAuthorizedEventDocument,
  getPublicEventDocumentVerification,
  listRecruitmentEvents,
  updateRecruitmentEvent,
} from './recruitment-events.repository';
import { createRecruitmentEventSchema, updateRecruitmentEventSchema } from './recruitment-events.schemas';

function handleError(res: Response, error: unknown) {
  if (error instanceof RecruitmentEventError || error instanceof EmployerError) {
    return res.status(error.statusCode).json({ success: false, error: error.message });
  }
  console.error('[recruitment-events] Request failed:', error instanceof Error ? error.name : 'UnknownError');
  return res.status(500).json({ success: false, error: 'Recruitment event request failed. Please try again.' });
}

export async function listRecruitmentEventsController(req: Request, res: Response) {
  try {
    return res.set('Cache-Control', 'no-store').json({ success: true, data: await listRecruitmentEvents(req.user!.userId) });
  } catch (error) {
    return handleError(res, error);
  }
}

export async function getRecruitmentEventAnalyticsController(req: Request, res: Response) {
  try {
    return res.set('Cache-Control', 'no-store').json({
      success: true,
      data: await getRecruitmentEventAnalytics(req.user!.userId),
    });
  } catch (error) {
    return handleError(res, error);
  }
}

export async function createRecruitmentEventController(req: Request, res: Response) {
  const parsed = createRecruitmentEventSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ success: false, error: 'Review the event details and selected applicants.', details: parsed.error.format() });
  }
  try {
    const data = await createRecruitmentEvent(req.user!.userId, parsed.data);
    return res.status(201).set('Cache-Control', 'no-store').json({ success: true, data });
  } catch (error) {
    return handleError(res, error);
  }
}

export async function updateRecruitmentEventController(req: Request, res: Response) {
  const parsedId = String(req.params.eventId || '').trim();
  const parsed = updateRecruitmentEventSchema.safeParse(req.body);
  if (!parsedId || !parsed.success) {
    return res.status(400).json({ success: false, error: 'Review the event details.' });
  }
  try {
    const data = await updateRecruitmentEvent(req.user!.userId, parsedId, parsed.data);
    return res.set('Cache-Control', 'no-store').json({ success: true, data });
  } catch (error) {
    return handleError(res, error);
  }
}

export async function cancelRecruitmentEventController(req: Request, res: Response) {
  const eventId = String(req.params.eventId || '').trim();
  if (!eventId) return res.status(400).json({ success: false, error: 'Invalid recruitment event.' });
  try {
    return res.set('Cache-Control', 'no-store').json({
      success: true,
      data: await cancelRecruitmentEvent(req.user!.userId, eventId),
    });
  } catch (error) {
    return handleError(res, error);
  }
}

export async function downloadEventDocumentController(req: Request, res: Response) {
  const reference = String(req.params.reference || '');
  if (!/^EVT-[A-F0-9]{20}$/.test(reference)) {
    return res.status(400).set('Cache-Control', 'no-store').json({ success: false, error: 'Invalid invitation reference.' });
  }
  try {
    const document = await getAuthorizedEventDocument(req.user!.userId, reference);
    if (!document) return res.status(404).set('Cache-Control', 'no-store').json({ success: false, error: 'Invitation document not found.' });
    const filename = `skillbridge-invitation-${document.id}-v${document.version}.pdf`;
    return res.set({
      'Cache-Control': 'no-store, private',
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${filename}"`,
    }).send(document.documentPdf);
  } catch (error) {
    return handleError(res, error);
  }
}

export async function verifyEventDocumentController(req: Request, res: Response) {
  const reference = String(req.params.reference || '');
  if (!/^EVT-[A-F0-9]{20}$/.test(reference)) {
    return res.status(400).set('Cache-Control', 'no-store').json({ success: false, error: 'Invalid invitation verification code.' });
  }
  try {
    const verification = await getPublicEventDocumentVerification(reference);
    if (!verification) {
      return res.status(404).set('Cache-Control', 'no-store').json({ success: false, valid: false, error: 'No issued invitation matches this verification code.' });
    }
    return res.set('Cache-Control', 'no-store').json({
      success: true,
      valid: verification.status === 'VALID',
      verification,
      notice: 'This verifies the issued invitation snapshot and current event/document status. It does not disclose candidate identity.',
    });
  } catch (error) {
    console.error('[recruitment-events] Public invitation verification failed:', error instanceof Error ? error.name : 'UnknownError');
    return res.status(503).set('Cache-Control', 'no-store').json({ success: false, error: 'Invitation verification is temporarily unavailable.' });
  }
}
