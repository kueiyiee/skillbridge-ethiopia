import argon2 from 'argon2';
import bcrypt from 'bcryptjs';

export async function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, {
    type: argon2.argon2id,
    memoryCost: 19_456,
    timeCost: 2,
    parallelism: 1,
  });
}

export function isArgon2idHash(passwordHash: string): boolean {
  return passwordHash.startsWith('$argon2id$');
}

export async function verifyPasswordHash(password: string, passwordHash: string): Promise<boolean> {
  if (isArgon2idHash(passwordHash)) return argon2.verify(passwordHash, password);
  if (/^\$2[aby]\$/.test(passwordHash)) return bcrypt.compare(password, passwordHash);
  return false;
}
