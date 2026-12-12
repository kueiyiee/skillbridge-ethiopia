import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { detectImage, isOrganizationLogoSizeAllowed, readImageDimensions } from './profile-media';
import { profileImageSchema, profileUpdateSchema } from './profile.schemas';

const validProfile = {
  firstName: 'System',
  middleName: '',
  lastName: 'Administrator',
  username: 'admin@skillbridge.ss',
  phone: '',
  dateOfBirth: '',
  gender: '',
  genderDescription: '',
  country: 'Ethiopia',
  region: '',
  city: '',
  headline: '',
  bio: '',
  preferredLanguage: 'en',
  portfolioUrl: '',
  linkedinUrl: '',
  website: '',
  profileVisibility: 'PRIVATE',
  showPhone: false,
  showEmail: false,
  showLocation: false,
  showGender: false,
  candidateSearchable: false,
  employerDiscoverable: false,
};

describe('profile update schema', () => {
  it('accepts the provisioned admin email as a username', () => {
    const result = profileUpdateSchema.safeParse(validProfile);
    assert.equal(result.success, true);
  });

  it('continues to accept regular usernames and empty optional usernames', () => {
    assert.equal(profileUpdateSchema.safeParse({ ...validProfile, username: 'admin_user' }).success, true);
    assert.equal(profileUpdateSchema.safeParse({ ...validProfile, username: '' }).success, true);
  });

  it('rejects malformed email-style usernames with a useful field error', () => {
    const result = profileUpdateSchema.safeParse({ ...validProfile, username: 'admin@' });
    assert.equal(result.success, false);
    if (!result.success) assert.match(result.error.issues[0].message, /valid email-style username/);
  });
});

describe('organization logo image validation', () => {
  it('accepts logo uploads and rejects unsupported image kinds', () => {
    assert.equal(profileImageSchema.safeParse({ kind: 'logo', data: 'aGVsbG8=' }).success, true);
    assert.equal(profileImageSchema.safeParse({ kind: 'svg', data: 'aGVsbG8=' }).success, false);
  });

  it('reads PNG and JPEG dimensions from their image headers', () => {
    const png = Buffer.alloc(24);
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(png);
    png.write('IHDR', 12, 'ascii');
    png.writeUInt32BE(640, 16);
    png.writeUInt32BE(320, 20);
    assert.deepEqual(readImageDimensions(png), { width: 640, height: 320 });

    const jpeg = Buffer.from('ffd8ffc000070800640080ffd9', 'hex');
    assert.deepEqual(readImageDimensions(jpeg), { width: 128, height: 100 });
  });

  it('reads WebP dimensions and enforces bounded logo dimensions', () => {
    const webp = Buffer.alloc(30);
    webp.write('RIFF', 0, 'ascii');
    webp.writeUInt32LE(22, 4);
    webp.write('WEBPVP8X', 8, 'ascii');
    webp.writeUInt32LE(10, 16);
    webp.writeUIntLE(799, 24, 3);
    webp.writeUIntLE(599, 27, 3);
    const dimensions = readImageDimensions(webp);
    assert.deepEqual(dimensions, { width: 800, height: 600 });
    assert.ok(dimensions);
    assert.equal(isOrganizationLogoSizeAllowed(dimensions), true);
    assert.equal(isOrganizationLogoSizeAllowed({ width: 31, height: 64 }), false);
    assert.equal(isOrganizationLogoSizeAllowed({ width: 4097, height: 64 }), false);
    assert.equal(detectImage(Buffer.from('<svg></svg>')), null);
  });
});