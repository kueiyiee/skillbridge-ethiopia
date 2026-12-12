import { randomUUID } from 'node:crypto';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Request, Response } from 'express';
import { isDurableUploadStorageConfigured } from '../../config/upload-storage';
import { detectImage, isOrganizationLogoSizeAllowed, readImageDimensions } from './profile-media';
import { profileImageSchema, profileUpdateSchema } from './profile.schemas';
import { getAccountProfile, ProfileConflictError, ProfileNotFoundError, removeProfileImage, updateAccountProfile, updateProfileImage } from './profile.repository';

const mediaDirectory = () => path.resolve(process.env.PROFILE_MEDIA_DIRECTORY || path.join(process.cwd(), 'data', 'profile-media'));
const mediaUrlPattern = /^\/api\/profile\/media\/([0-9a-f-]{36}\.(?:jpg|png|webp))$/i;
const imageLimit = Math.min(5 * 1024 * 1024, Math.max(256 * 1024, Number(process.env.PROFILE_IMAGE_MAX_BYTES) || 2 * 1024 * 1024));

function sendError(res: Response, error: unknown) {
  if (error instanceof ProfileConflictError) return res.status(409).json({ success: false, error: error.message });
  if (error instanceof ProfileNotFoundError) return res.status(404).json({ success: false, error: error.message });
  console.error('[profile] Request failed:', error instanceof Error ? error.name : 'UnknownError');
  return res.status(500).json({ success: false, error: 'Profile request failed. Please try again.' });
}

export async function getMyProfileController(req: Request, res: Response) {
  try {
    const profile = await getAccountProfile(req.user!);
    if (!profile) return res.status(404).json({ success: false, error: 'Account profile not found.' });
    return res.set('Cache-Control', 'no-store').json({ success: true, data: profile });
  } catch (error) {
    return sendError(res, error);
  }
}

export async function updateMyProfileController(req: Request, res: Response) {
  const parsed = profileUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const field = issue?.path.join('.') || 'profile';
    return res.status(400).json({ success: false, error: `${field}: ${issue?.message || 'Please review this field and try again.'}` });
  }
  if (parsed.data.gender === 'SELF_DESCRIBED' && !parsed.data.genderDescription?.trim()) {
    return res.status(400).json({ success: false, error: 'Enter your self-described gender, or choose another option.' });
  }
  try {
    await updateAccountProfile(req.user!, parsed.data);
    const profile = await getAccountProfile(req.user!);
    return res.set('Cache-Control', 'no-store').json({ success: true, data: profile });
  } catch (error) {
    return sendError(res, error);
  }
}

export async function uploadMyProfileImageController(req: Request, res: Response) {
  const parsed = profileImageSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ success: false, error: 'Choose a JPG, PNG, or WebP image under the upload limit.' });
  if (parsed.data.kind === 'logo' && req.user?.role !== 'EMPLOYER') {
    return res.status(403).json({ success: false, error: 'Only employer accounts can manage an organization logo.' });
  }
  if (!isDurableUploadStorageConfigured()) {
    return res.status(503).json({ success: false, error: 'Profile image uploads are temporarily disabled until durable storage is configured.' });
  }

  if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(parsed.data.data)) {
    return res.status(400).json({ success: false, error: 'The image data is invalid.' });
  }
  const bytes = Buffer.from(parsed.data.data, 'base64');
  const allowedImageBytes = parsed.data.kind === 'logo' ? Math.min(imageLimit, 2 * 1024 * 1024) : imageLimit;
  if (!bytes.length || bytes.length > allowedImageBytes) {
    return res.status(413).json({ success: false, error: `Images must be ${Math.ceil(allowedImageBytes / 1024 / 1024)} MB or smaller.` });
  }
  const image = detectImage(bytes);
  if (!image) return res.status(415).json({ success: false, error: 'Only valid JPG, PNG, and WebP images are supported.' });
  if (parsed.data.kind === 'logo') {
    const dimensions = readImageDimensions(bytes, image);
    if (!dimensions) return res.status(415).json({ success: false, error: 'The organization logo image could not be validated.' });
    if (!isOrganizationLogoSizeAllowed(dimensions)) {
      return res.status(400).json({ success: false, error: 'Organization logos must be between 32 and 4096 pixels per side, with no more than 12 megapixels.' });
    }
  }

  const filename = `${randomUUID()}.${image.extension}`;
  const url = `/api/profile/media/${filename}`;
  try {
    await mkdir(mediaDirectory(), { recursive: true });
    await writeFile(path.join(mediaDirectory(), filename), bytes, { flag: 'wx', mode: 0o600 });
    const existing = await getAccountProfile(req.user!);
    const account = existing?.user as Record<string, unknown> | undefined;
    const roleProfile = existing?.roleProfile;
    const oldUrl = String(parsed.data.kind === 'avatar'
      ? account?.avatarUrl || ''
      : parsed.data.kind === 'cover'
        ? account?.coverUrl || ''
        : roleProfile?.logoUrl || '') || null;
    await updateProfileImage(req.user!.userId, parsed.data.kind, url);
    await deleteStoredImage(oldUrl);
    return res.status(201).json({ success: true, data: { kind: parsed.data.kind, url } });
  } catch (error) {
    await unlink(path.join(mediaDirectory(), filename)).catch((cleanupError: unknown) => {
      console.error('[profile] Could not clean up an unsuccessful image upload:', cleanupError instanceof Error ? cleanupError.name : 'UnknownError');
    });
    return sendError(res, error);
  }
}

async function deleteStoredImage(url: string | null) {
  if (!url) return;
  const match = mediaUrlPattern.exec(url);
  if (!match) return;
  await unlink(path.join(mediaDirectory(), match[1])).catch((error: unknown) => {
    if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) {
      console.error('[profile] Could not remove a replaced image:', error instanceof Error ? error.name : 'UnknownError');
    }
  });
}

export async function removeMyProfileImageController(req: Request, res: Response) {
  const kind = req.params.kind;
  if (kind !== 'avatar' && kind !== 'cover' && kind !== 'logo') return res.status(400).json({ success: false, error: 'Unknown image type.' });
  if (kind === 'logo' && req.user?.role !== 'EMPLOYER') {
    return res.status(403).json({ success: false, error: 'Only employer accounts can manage an organization logo.' });
  }
  try {
    const url = await removeProfileImage(req.user!.userId, kind);
    await deleteStoredImage(url);
    return res.json({ success: true });
  } catch (error) {
    return sendError(res, error);
  }
}

export async function getProfileMediaController(req: Request, res: Response) {
  const filename = req.params.filename;
  if (!/^[0-9a-f-]{36}\.(?:jpg|png|webp)$/i.test(filename)) return res.status(404).end();
  try {
    const bytes = await readFile(path.join(mediaDirectory(), filename));
    const image = detectImage(bytes);
    if (!image) return res.status(404).end();
    return res.set({
      'Content-Type': image.contentType,
      'Content-Length': String(bytes.length),
      'Cache-Control': 'private, max-age=3600',
      'X-Content-Type-Options': 'nosniff',
      'Content-Disposition': 'inline',
    }).send(bytes);
  } catch {
    return res.status(404).end();
  }
}