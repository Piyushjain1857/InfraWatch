import crypto from 'node:crypto';
import { prisma } from '../utils/prisma.js';
import { env } from '../utils/env.js';
import {
  hashPassword,
  verifyPassword,
  sha256,
  generateRandomToken,
  signCsrfToken,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  REFRESH_TOKEN_TTL_MS,
} from '../utils/crypto.js';
import {
  ACCESS_COOKIE,
  CSRF_COOKIE,
  REFRESH_COOKIE,
  setAuthCookies,
  setCsrfCookie,
  clearAuthCookies,
} from '../utils/cookies.js';
import { badRequest, conflict, forbidden, tooManyRequests, unauthorized } from '../utils/errors.js';
import { sanitizeUser, sendSuccess } from '../utils/response.js';
import { recordAuditLog } from '../services/auditService.js';
import { sendPasswordResetEmail } from '../services/emailService.js';

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 15 * 60 * 1000;

async function issueSessionForUser(user, req, res) {
  const tokenId = crypto.randomUUID();
  const familyId = crypto.randomUUID();
  const refreshToken = signRefreshToken({ userId: user.id, tokenId, familyId });
  const accessToken = signAccessToken(user);
  const csrfToken = signCsrfToken();

  await prisma.refreshToken.create({
    data: {
      id: tokenId,
      userId: user.id,
      tokenHash: sha256(refreshToken),
      familyId,
      expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
      userAgent: req.get('user-agent')?.slice(0, 300) || null,
      ipAddress: req.ip || null,
    },
  });

  setAuthCookies(res, { accessToken, refreshToken, csrfToken });
  return { csrfToken };
}

export async function getCsrfToken(req, res) {
  const existing = req.cookies?.[CSRF_COOKIE];
  const csrfToken = existing && existing.includes('.') ? existing : signCsrfToken();
  setCsrfCookie(res, csrfToken);
  return sendSuccess(res, 200, 'CSRF token issued', { csrfToken });
}

export async function register(req, res, next) {
  try {
    const registrationSetting = await prisma.systemSetting.findUnique({
      where: { key: 'allow_public_registration' },
    });
    if (registrationSetting && registrationSetting.value === 'false') {
      throw forbidden('Public citizen registration is currently disabled by platform administrators');
    }

    const { fullName, email, phone, password } = req.body;

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw conflict('An account with this email address already exists', 'EMAIL_EXISTS');
    }

    const passwordHash = await hashPassword(password);

    const user = await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          fullName,
          email,
          phone,
          passwordHash,
          // Always force CITIZEN on public registration
          role: 'CITIZEN',
          isActive: true,
        },
        include: {
          department: { select: { id: true, name: true, slug: true } },
        },
      });

      await recordAuditLog(tx, {
        actorId: created.id,
        action: 'CITIZEN_REGISTERED',
        entityType: 'User',
        entityId: created.id,
        details: { email: created.email },
        req,
      });

      return created;
    });

    const { csrfToken } = await issueSessionForUser(user, req, res);
    return sendSuccess(res, 201, 'Registration successful', {
      user: sanitizeUser(user),
      csrfToken,
    });
  } catch (err) {
    return next(err);
  }
}

export async function login(req, res, next) {
  try {
    const { email, password } = req.body;

    const user = await prisma.user.findUnique({
      where: { email },
      include: {
        department: { select: { id: true, name: true, slug: true } },
      },
    });

    if (!user) {
      throw unauthorized('Invalid email or password', 'INVALID_CREDENTIALS');
    }

    if (user.lockedUntil && user.lockedUntil > new Date()) {
      throw tooManyRequests('Account temporarily locked due to repeated failed login attempts. Try again later.', 'ACCOUNT_LOCKED');
    }

    const validPassword = await verifyPassword(user.passwordHash, password);
    if (!validPassword) {
      const nextAttempts = user.failedLoginAttempts + 1;
      const shouldLock = nextAttempts >= MAX_FAILED_ATTEMPTS;

      await prisma.$transaction(async (tx) => {
        await tx.user.update({
          where: { id: user.id },
          data: {
            failedLoginAttempts: shouldLock ? 0 : nextAttempts,
            lockedUntil: shouldLock ? new Date(Date.now() + LOCKOUT_DURATION_MS) : null,
          },
        });

        if (shouldLock) {
          await recordAuditLog(tx, {
            actorId: user.id,
            action: 'ACCOUNT_LOCKED',
            entityType: 'User',
            entityId: user.id,
            details: { reason: 'Repeated failed login attempts' },
            req,
          });
        }
      });

      if (shouldLock) {
        throw tooManyRequests('Account temporarily locked due to repeated failed login attempts. Try again later.', 'ACCOUNT_LOCKED');
      }
      throw unauthorized('Invalid email or password', 'INVALID_CREDENTIALS');
    }

    if (!user.isActive) {
      throw unauthorized('Invalid email or password', 'ACCOUNT_INACTIVE');
    }

    const updatedUser = await prisma.user.update({
      where: { id: user.id },
      data: {
        failedLoginAttempts: 0,
        lockedUntil: null,
        lastLoginAt: new Date(),
      },
      include: {
        department: { select: { id: true, name: true, slug: true } },
      },
    });

    const { csrfToken } = await issueSessionForUser(updatedUser, req, res);
    return sendSuccess(res, 200, 'Signed in successfully', {
      user: sanitizeUser(updatedUser),
      csrfToken,
    });
  } catch (err) {
    return next(err);
  }
}

export async function refresh(req, res, next) {
  try {
    const rawRefreshToken = req.cookies?.[REFRESH_COOKIE];
    if (!rawRefreshToken) {
      throw unauthorized('Refresh session missing', 'REFRESH_MISSING');
    }

    let payload;
    try {
      payload = verifyRefreshToken(rawRefreshToken);
    } catch {
      clearAuthCookies(res);
      throw unauthorized('Refresh session is invalid or expired', 'REFRESH_INVALID');
    }

    const tokenHash = sha256(rawRefreshToken);
    const storedToken = await prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: {
        user: {
          include: {
            department: { select: { id: true, name: true, slug: true } },
          },
        },
      },
    });

    if (!storedToken) {
      // Unknown token with valid signature: revoke entire family defensively
      if (payload.fam) {
        await prisma.refreshToken.updateMany({
          where: { familyId: payload.fam, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }
      clearAuthCookies(res);
      throw unauthorized('Session is no longer valid. Please sign in again.', 'REFRESH_NOT_FOUND');
    }

    // Refresh-token reuse detection
    if (storedToken.revokedAt !== null) {
      await prisma.$transaction(async (tx) => {
        await tx.refreshToken.updateMany({
          where: { familyId: storedToken.familyId, revokedAt: null },
          data: { revokedAt: new Date() },
        });

        await recordAuditLog(tx, {
          actorId: storedToken.userId,
          action: 'REFRESH_TOKEN_REUSE_DETECTED',
          entityType: 'RefreshToken',
          entityId: storedToken.id,
          details: { familyId: storedToken.familyId },
          req,
        });
      });

      clearAuthCookies(res);
      throw unauthorized(
        'Session terminated due to detected token reuse. Please sign in again.',
        'REFRESH_TOKEN_REUSE'
      );
    }

    if (storedToken.expiresAt <= new Date() || !storedToken.user.isActive) {
      await prisma.refreshToken.update({
        where: { id: storedToken.id },
        data: { revokedAt: new Date() },
      });
      clearAuthCookies(res);
      throw unauthorized('Session expired or account deactivated', 'REFRESH_EXPIRED');
    }

    const newTokenId = crypto.randomUUID();
    const newRefreshToken = signRefreshToken({
      userId: storedToken.userId,
      tokenId: newTokenId,
      familyId: storedToken.familyId,
    });
    const newAccessToken = signAccessToken(storedToken.user);
    const csrfToken = signCsrfToken();

    await prisma.$transaction(async (tx) => {
      await tx.refreshToken.create({
        data: {
          id: newTokenId,
          userId: storedToken.userId,
          tokenHash: sha256(newRefreshToken),
          familyId: storedToken.familyId,
          expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
          userAgent: req.get('user-agent')?.slice(0, 300) || null,
          ipAddress: req.ip || null,
        },
      });

      await tx.refreshToken.update({
        where: { id: storedToken.id },
        data: {
          revokedAt: new Date(),
          replacedByTokenId: newTokenId,
        },
      });
    });

    setAuthCookies(res, {
      accessToken: newAccessToken,
      refreshToken: newRefreshToken,
      csrfToken,
    });

    return sendSuccess(res, 200, 'Session refreshed', {
      user: sanitizeUser(storedToken.user),
      csrfToken,
    });
  } catch (err) {
    return next(err);
  }
}

export async function logout(req, res, next) {
  try {
    const rawRefreshToken = req.cookies?.[REFRESH_COOKIE];
    if (rawRefreshToken) {
      const tokenHash = sha256(rawRefreshToken);
      const tokenRecord = await prisma.refreshToken.findUnique({ where: { tokenHash } });
      if (tokenRecord) {
        await prisma.refreshToken.updateMany({
          where: { familyId: tokenRecord.familyId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }
    }

    clearAuthCookies(res);
    return sendSuccess(res, 200, 'Logged out successfully');
  } catch (err) {
    return next(err);
  }
}

export async function getMe(req, res) {
  const existingCsrf = req.cookies?.[CSRF_COOKIE];
  const csrfToken = existingCsrf && existingCsrf.includes('.') ? existingCsrf : signCsrfToken();
  setCsrfCookie(res, csrfToken);
  return sendSuccess(res, 200, 'Authenticated user retrieved', {
    user: sanitizeUser(req.user),
    csrfToken,
  });
}

export async function forgotPassword(req, res, next) {
  try {
    const { email } = req.body;
    const user = await prisma.user.findUnique({ where: { email } });

    if (user && user.isActive) {
      const rawToken = generateRandomToken(32);
      const tokenHash = sha256(rawToken);
      const expiresAt = new Date(Date.now() + 30 * 60 * 1000);

      await prisma.$transaction(async (tx) => {
        await tx.passwordResetToken.updateMany({
          where: { userId: user.id, usedAt: null },
          data: { usedAt: new Date() },
        });
        await tx.passwordResetToken.create({
          data: {
            userId: user.id,
            tokenHash,
            expiresAt,
          },
        });
        await recordAuditLog(tx, {
          actorId: user.id,
          action: 'PASSWORD_RESET_REQUESTED',
          entityType: 'User',
          entityId: user.id,
          req,
        });
      });

      const primaryOrigin = env.ALLOWED_ORIGINS[0] || 'http://localhost:5173';
      const resetUrl = `${primaryOrigin}/reset-password?token=${rawToken}`;
      await sendPasswordResetEmail({
        to: user.email,
        fullName: user.fullName,
        resetUrl,
      });
    }

    return sendSuccess(
      res,
      200,
      'If an account with that email exists, password reset instructions have been sent.'
    );
  } catch (err) {
    return next(err);
  }
}

export async function resetPassword(req, res, next) {
  try {
    const { token, newPassword } = req.body;
    const tokenHash = sha256(token);

    const record = await prisma.passwordResetToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (!record || record.usedAt !== null || record.expiresAt <= new Date() || !record.user.isActive) {
      throw badRequest('Password reset link is invalid or has expired', null, 'INVALID_RESET_TOKEN');
    }

    const passwordHash = await hashPassword(newPassword);

    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: record.userId },
        data: {
          passwordHash,
          failedLoginAttempts: 0,
          lockedUntil: null,
        },
      });

      await tx.passwordResetToken.update({
        where: { id: record.id },
        data: { usedAt: new Date() },
      });

      // Revoke all refresh tokens across devices upon password reset
      await tx.refreshToken.updateMany({
        where: { userId: record.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });

      await recordAuditLog(tx, {
        actorId: record.userId,
        action: 'PASSWORD_RESET_COMPLETED',
        entityType: 'User',
        entityId: record.userId,
        req,
      });
    });

    clearAuthCookies(res);
    return sendSuccess(res, 200, 'Password has been reset successfully. Please sign in.');
  } catch (err) {
    return next(err);
  }
}

export async function changePassword(req, res, next) {
  try {
    const { currentPassword, newPassword } = req.body;

    const user = await prisma.user.findUnique({ where: { id: req.user.id } });
    if (!user) {
      throw unauthorized('User account not found');
    }

    const matches = await verifyPassword(user.passwordHash, currentPassword);
    if (!matches) {
      throw badRequest('Current password is incorrect', null, 'INVALID_CURRENT_PASSWORD');
    }

    if (currentPassword === newPassword) {
      throw badRequest('New password must differ from your current password', null, 'SAME_PASSWORD');
    }

    const passwordHash = await hashPassword(newPassword);

    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: user.id },
        data: { passwordHash },
      });

      await tx.refreshToken.updateMany({
        where: { userId: user.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });

      await recordAuditLog(tx, {
        actorId: user.id,
        action: 'PASSWORD_CHANGED',
        entityType: 'User',
        entityId: user.id,
        req,
      });
    });

    const updatedUser = await prisma.user.findUnique({
      where: { id: user.id },
      include: { department: { select: { id: true, name: true, slug: true } } },
    });

    const { csrfToken } = await issueSessionForUser(updatedUser, req, res);
    return sendSuccess(res, 200, 'Password updated successfully', {
      user: sanitizeUser(updatedUser),
      csrfToken,
    });
  } catch (err) {
    return next(err);
  }
}
