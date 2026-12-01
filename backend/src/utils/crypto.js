import crypto from 'node:crypto';
import argon2 from 'argon2';
import jwt from 'jsonwebtoken';
import { env } from './env.js';

export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60; // 15 minutes
export const REFRESH_TOKEN_TTL_DAYS = 7;
export const REFRESH_TOKEN_TTL_MS = REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000;
export const MFA_CHALLENGE_TTL_SECONDS = 5 * 60; // 5 minutes

export async function hashPassword(password) {
  return argon2.hash(password, {
    type: argon2.argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 1,
  });
}

export async function verifyPassword(hash, password) {
  try {
    return await argon2.verify(hash, password);
  } catch {
    return false;
  }
}

export function sha256(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

export function generateRandomToken(byteLength = 32) {
  return crypto.randomBytes(byteLength).toString('hex');
}

function getMfaCipherKey() {
  return crypto.createHash('sha256').update(String(env.MFA_ENCRYPTION_KEY)).digest();
}

export function encryptSecret(plaintext) {
  const key = getMfaCipherKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(String(plaintext), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}.${tag.toString('hex')}.${encrypted.toString('hex')}`;
}

export function decryptSecret(payload) {
  if (!payload || typeof payload !== 'string') return null;
  const parts = payload.split('.');
  if (parts.length !== 3) return null;
  const [ivHex, tagHex, encHex] = parts;
  const key = getMfaCipherKey();
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const decrypted = Buffer.concat([decipher.update(Buffer.from(encHex, 'hex')), decipher.final()]);
  return decrypted.toString('utf8');
}

// RFC 4648 Base32 encode/decode and RFC 6238 TOTP (SHA-1, 6 digits, 30s period)
const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function generateBase32Secret(byteLength = 20) {
  const bytes = crypto.randomBytes(byteLength);
  let bits = 0;
  let value = 0;
  let output = '';
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

function decodeBase32(input) {
  const cleaned = String(input || '')
    .toUpperCase()
    .replace(/=+$/, '')
    .replace(/\s+/g, '');
  let bits = 0;
  let value = 0;
  const bytes = [];
  for (const ch of cleaned) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx === -1) throw new Error('Invalid Base32 secret');
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

export function generateTotpCode(secretBase32, timestampMs = Date.now(), stepSeconds = 30) {
  const key = decodeBase32(secretBase32);
  const counter = Math.floor(timestampMs / 1000 / stepSeconds);
  const counterBuf = Buffer.alloc(8);
  counterBuf.writeBigUInt64BE(BigInt(counter));
  const hmac = crypto.createHmac('sha1', key).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const codeInt =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(codeInt % 1000000).padStart(6, '0');
}

export function verifyTotpCode(secretBase32, token, windowSteps = 1) {
  const normalized = String(token || '').replace(/\s+/g, '');
  if (!/^\d{6}$/.test(normalized)) return false;
  const now = Date.now();
  for (let delta = -windowSteps; delta <= windowSteps; delta++) {
    const candidate = generateTotpCode(secretBase32, now + delta * 30000);
    const a = Buffer.from(candidate, 'utf8');
    const b = Buffer.from(normalized, 'utf8');
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
      return true;
    }
  }
  return false;
}

export function buildOtpAuthUri({ email, secret, issuer = 'InfraWatch AI' }) {
  const label = encodeURIComponent(`${issuer}:${email}`);
  return `otpauth://totp/${label}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;
}

export function signCsrfToken() {
  const nonce = crypto.randomBytes(24).toString('hex');
  const signature = crypto
    .createHmac('sha256', env.CSRF_SECRET)
    .update(nonce)
    .digest('hex');
  return `${nonce}.${signature}`;
}

export function verifyCsrfTokenPair(cookieToken, headerToken) {
  if (!cookieToken || !headerToken || typeof cookieToken !== 'string' || typeof headerToken !== 'string') {
    return false;
  }
  const cookieBuf = Buffer.from(cookieToken, 'utf8');
  const headerBuf = Buffer.from(headerToken, 'utf8');
  if (cookieBuf.length !== headerBuf.length) {
    return false;
  }
  if (!crypto.timingSafeEqual(cookieBuf, headerBuf)) {
    return false;
  }
  const parts = cookieToken.split('.');
  if (parts.length !== 2) return false;
  const [nonce, sig] = parts;
  if (!nonce || !sig) return false;

  const expectedSig = crypto
    .createHmac('sha256', env.CSRF_SECRET)
    .update(nonce)
    .digest('hex');

  const sigBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expectedBuf);
}

export function signAccessToken(user, sessionId = null) {
  return jwt.sign(
    {
      sub: user.id,
      role: user.role,
      departmentId: user.departmentId || null,
      sid: sessionId || null,
      type: 'access',
    },
    env.JWT_ACCESS_SECRET,
    {
      expiresIn: ACCESS_TOKEN_TTL_SECONDS,
      issuer: 'infrawatch',
      audience: 'infrawatch-api',
    }
  );
}

export function verifyAccessToken(token) {
  const payload = jwt.verify(token, env.JWT_ACCESS_SECRET, {
    issuer: 'infrawatch',
    audience: 'infrawatch-api',
  });
  if (payload.type !== 'access') {
    throw new Error('Invalid token type');
  }
  return payload;
}

export function signRefreshToken({ userId, tokenId, familyId, sessionId = null }) {
  return jwt.sign(
    {
      sub: userId,
      jti: tokenId,
      fam: familyId,
      sid: sessionId || null,
      type: 'refresh',
    },
    env.JWT_REFRESH_SECRET,
    {
      expiresIn: `${REFRESH_TOKEN_TTL_DAYS}d`,
      issuer: 'infrawatch',
      audience: 'infrawatch-auth',
    }
  );
}

export function verifyRefreshToken(token) {
  const payload = jwt.verify(token, env.JWT_REFRESH_SECRET, {
    issuer: 'infrawatch',
    audience: 'infrawatch-auth',
  });
  if (payload.type !== 'refresh') {
    throw new Error('Invalid token type');
  }
  return payload;
}

export function signMfaChallengeToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      role: user.role,
      type: 'mfa_challenge',
    },
    env.JWT_ACCESS_SECRET,
    {
      expiresIn: MFA_CHALLENGE_TTL_SECONDS,
      issuer: 'infrawatch',
      audience: 'infrawatch-mfa',
    }
  );
}

export function verifyMfaChallengeToken(token) {
  const payload = jwt.verify(token, env.JWT_ACCESS_SECRET, {
    issuer: 'infrawatch',
    audience: 'infrawatch-mfa',
  });
  if (payload.type !== 'mfa_challenge') {
    throw new Error('Invalid MFA challenge token');
  }
  return payload;
}
