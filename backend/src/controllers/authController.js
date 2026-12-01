import crypto from 'node:crypto';
import QRCode from 'qrcode';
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
  signMfaChallengeToken,
  verifyMfaChallengeToken,
  generateBase32Secret,
  encryptSecret,
  decryptSecret,
  verifyTotpCode,
  buildOtpAuthUri,
  REFRESH_TOKEN_TTL_MS,
} from '../utils/crypto.js';
import {
  CSRF_COOKIE,
  REFRESH_COOKIE,
  setAuthCookies,
  setCsrfCookie,
  clearAuthCookies,
} from '../utils/cookies.js';
import { badRequest, conflict, forbidden, tooManyRequests, unauthorized } from '../utils/errors.js';
import { sanitizeUser, sendSuccess } from '../utils/response.js';
import { recordAuditLog } from '../services/auditService.js';
import { recordSecurityEvent } from '../services/securityEventService.js';
import { sendPasswordResetEmail } from '../services/emailService.js';
import { getPermissionsForRole } from '../services/rbacService.js';

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 15 * 60 * 1000;
const USER_SESSION_INCLUDE = {
  department: { select: { id: true, name: true, slug: true, code: true } },
  ward: { select: { id: true, name: true, code: true } },
  fieldWorkerProfile: {
    select: {
      id: true,
      badgeNumber: true,
      specialization: true,
      isAvailable: true,
      locationConsentGranted: true,
      maxActiveTasks: true,
      completedTasksCount: true,
      avgCompletionHours: true,
    },
  },
};

function parseDeviceSummary(userAgent = '') {
  const ua = String(userAgent || '').toLowerCase();
  if (!ua) return 'Unknown Client';
  if (ua.includes('mobile') || ua.includes('android') || ua.includes('iphone')) return 'Mobile Browser';
  if (ua.includes('curl') || ua.includes('supertest') || ua.includes('postman')) return 'API Client';
  if (ua.includes('chrome')) return 'Desktop Chrome';
  if (ua.includes('firefox')) return 'Desktop Firefox';
  if (ua.includes('safari')) return 'Desktop Safari';
  return 'Web Browser';
}

async function issueSessionForUser(user, req, res, { mfaVerified = false } = {}) {
  const tokenId = crypto.randomUUID();
  const familyId = crypto.randomUUID();
  const sessionId = crypto.randomUUID();
  const expiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_MS);
  const userAgent = req.get('user-agent')?.slice(0, 300) || null;
  const ipAddress = req.ip || null;

  const refreshToken = signRefreshToken({ userId: user.id, tokenId, familyId, sessionId });
  const accessToken = signAccessToken(user, sessionId);
  const csrfToken = signCsrfToken();

  await prisma.$transaction(async (tx) => {
    await tx.session.create({
      data: {
        id: sessionId,
        userId: user.id,
        familyId,
        deviceInfo: parseDeviceSummary(userAgent || ''),
        userAgent,
        ipAddress,
        mfaVerified,
        expiresAt,
      },
    });

    await tx.refreshToken.create({
      data: {
        id: tokenId,
        userId: user.id,
        sessionId,
        tokenHash: sha256(refreshToken),
        familyId,
        expiresAt,
        userAgent,
        ipAddress,
      },
    });
  });

  setAuthCookies(res, { accessToken, refreshToken, csrfToken });
  return { csrfToken, sessionId };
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

    const { fullName, email, phone, password, preferredLocale } = req.body;

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw conflict('An account with this email address already exists', 'EMAIL_EXISTS');
    }

    const passwordHash = await hashPassword(password);
    const citizenRole = await prisma.role.findUnique({ where: { code: 'CITIZEN' } }).catch(() => null);

    const user = await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          fullName,
          email,
          phone,
          passwordHash,
          // Always force CITIZEN on public registration
          role: 'CITIZEN',
          roleId: citizenRole?.id || null,
          preferredLocale: preferredLocale || 'en',
          isActive: true,
        },
        include: USER_SESSION_INCLUDE,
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
      user: sanitizeUser(user, getPermissionsForRole(user.role)),
      csrfToken,
    });
  } catch (err) {
    return next(err);
  }
}

export async function login(req, res, next) {
  try {
    const { email, password, totpCode } = req.body;

    const user = await prisma.user.findUnique({
      where: { email },
      include: USER_SESSION_INCLUDE,
    });

    if (!user) {
      await recordSecurityEvent(prisma, {
        eventType: 'LOGIN_FAILED_UNKNOWN_ACCOUNT',
        severity: 'LOW',
        details: { email },
        req,
      });
      throw unauthorized('Invalid email or password', 'INVALID_CREDENTIALS');
    }

    if (user.lockedUntil && user.lockedUntil > new Date()) {
      await recordSecurityEvent(prisma, {
        userId: user.id,
        eventType: 'LOGIN_ATTEMPT_WHILE_LOCKED',
        severity: 'MEDIUM',
        details: { email: user.email },
        req,
      });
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

        await recordSecurityEvent(tx, {
          userId: user.id,
          eventType: shouldLock ? 'ACCOUNT_LOCKED' : 'LOGIN_FAILED',
          severity: shouldLock ? 'HIGH' : 'LOW',
          details: { email: user.email, attempt: nextAttempts },
          req,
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
      await recordSecurityEvent(prisma, {
        userId: user.id,
        eventType: 'LOGIN_DISABLED_ACCOUNT',
        severity: 'MEDIUM',
        details: { email: user.email },
        req,
      });
      throw unauthorized('Invalid email or password', 'ACCOUNT_INACTIVE');
    }

    // Check TOTP MFA if enabled on account
    let mfaVerified = false;
    if (user.mfaEnabled && user.mfaSecret) {
      const secret = decryptSecret(user.mfaSecret);
      if (!totpCode) {
        const mfaChallengeToken = signMfaChallengeToken(user);
        return sendSuccess(res, 200, 'Multi-factor authentication required', {
          mfaRequired: true,
          mfaChallengeToken,
        });
      }
      const validTotp = secret ? verifyTotpCode(secret, totpCode) : false;
      if (!validTotp) {
        await recordSecurityEvent(prisma, {
          userId: user.id,
          eventType: 'MFA_VERIFICATION_FAILED',
          severity: 'MEDIUM',
          details: { email: user.email },
          req,
        });
        throw unauthorized('Invalid multi-factor authentication code', 'INVALID_MFA_CODE');
      }
      mfaVerified = true;
    }

    const updatedUser = await prisma.user.update({
      where: { id: user.id },
      data: {
        failedLoginAttempts: 0,
        lockedUntil: null,
        lastLoginAt: new Date(),
      },
      include: USER_SESSION_INCLUDE,
    });

    const { csrfToken } = await issueSessionForUser(updatedUser, req, res, { mfaVerified });
    const isPrivileged = ['ADMIN', 'SUPER_ADMIN', 'DEPARTMENT_MANAGER'].includes(updatedUser.role);
    const mfaSetupRecommended = isPrivileged && env.REQUIRE_PRIVILEGED_MFA && !updatedUser.mfaEnabled;

    return sendSuccess(res, 200, 'Signed in successfully', {
      user: sanitizeUser(updatedUser, getPermissionsForRole(updatedUser.role)),
      csrfToken,
      mfaSetupRecommended,
    });
  } catch (err) {
    return next(err);
  }
}

export async function verifyMfaLogin(req, res, next) {
  try {
    const { mfaChallengeToken, code } = req.body;

    let payload;
    try {
      payload = verifyMfaChallengeToken(mfaChallengeToken);
    } catch {
      throw unauthorized('MFA challenge expired. Please sign in again.', 'MFA_CHALLENGE_EXPIRED');
    }

    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      include: USER_SESSION_INCLUDE,
    });

    if (!user || !user.isActive || !user.mfaEnabled || !user.mfaSecret) {
      throw unauthorized('Multi-factor authentication is not active for this account');
    }

    const secret = decryptSecret(user.mfaSecret);
    let verified = secret ? verifyTotpCode(secret, code) : false;

    // Allow single-use recovery backup code fallback
    let remainingBackupCodes = Array.isArray(user.mfaBackupCodes) ? [...user.mfaBackupCodes] : [];
    if (!verified && remainingBackupCodes.length > 0) {
      const codeHash = sha256(code.trim().toUpperCase());
      const matchIdx = remainingBackupCodes.indexOf(codeHash);
      if (matchIdx !== -1) {
        verified = true;
        remainingBackupCodes.splice(matchIdx, 1);
      }
    }

    if (!verified) {
      await recordSecurityEvent(prisma, {
        userId: user.id,
        eventType: 'MFA_VERIFICATION_FAILED',
        severity: 'MEDIUM',
        details: { email: user.email },
        req,
      });
      throw unauthorized('Invalid verification code', 'INVALID_MFA_CODE');
    }

    const updatedUser = await prisma.user.update({
      where: { id: user.id },
      data: {
        failedLoginAttempts: 0,
        lockedUntil: null,
        lastLoginAt: new Date(),
        mfaBackupCodes: remainingBackupCodes,
      },
      include: USER_SESSION_INCLUDE,
    });

    await recordAuditLog(prisma, {
      actorId: updatedUser.id,
      action: 'MFA_LOGIN_VERIFIED',
      entityType: 'User',
      entityId: updatedUser.id,
      req,
    });

    const { csrfToken } = await issueSessionForUser(updatedUser, req, res, { mfaVerified: true });
    return sendSuccess(res, 200, 'Signed in successfully', {
      user: sanitizeUser(updatedUser, getPermissionsForRole(updatedUser.role)),
      csrfToken,
    });
  } catch (err) {
    return next(err);
  }
}

export async function setupMfa(req, res, next) {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.user.id } });
    if (!user) throw unauthorized('User not found');

    const secret = generateBase32Secret(20);
    const otpauthUrl = buildOtpAuthUri({ email: user.email, secret, issuer: 'InfraWatch AI' });
    const qrDataUrl = await QRCode.toDataURL(otpauthUrl, { width: 220, margin: 1 });

    await prisma.user.update({
      where: { id: user.id },
      data: {
        mfaSecret: encryptSecret(secret),
      },
    });

    return sendSuccess(res, 200, 'MFA setup initialized. Scan QR code and verify with a 6-digit code.', {
      secret,
      otpauthUrl,
      qrDataUrl,
    });
  } catch (err) {
    return next(err);
  }
}

export async function enableMfa(req, res, next) {
  try {
    const { code } = req.body;
    const user = await prisma.user.findUnique({ where: { id: req.user.id } });
    if (!user || !user.mfaSecret) {
      throw badRequest('MFA setup has not been initialized yet', null, 'MFA_NOT_INITIALIZED');
    }

    const secret = decryptSecret(user.mfaSecret);
    if (!secret || !verifyTotpCode(secret, code)) {
      throw badRequest('Invalid 6-digit verification code', null, 'INVALID_MFA_CODE');
    }

    const backupCodes = Array.from({ length: 6 }, () =>
      crypto.randomBytes(4).toString('hex').toUpperCase()
    );
    const hashedCodes = backupCodes.map((c) => sha256(c));

    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: user.id },
        data: {
          mfaEnabled: true,
          mfaVerifiedAt: new Date(),
          mfaBackupCodes: hashedCodes,
        },
      });

      await recordAuditLog(tx, {
        actorId: user.id,
        action: 'MFA_ENABLED',
        entityType: 'User',
        entityId: user.id,
        req,
      });

      await recordSecurityEvent(tx, {
        userId: user.id,
        eventType: 'MFA_ENABLED',
        severity: 'INFO',
        req,
      });
    });

    return sendSuccess(res, 200, 'Multi-factor authentication enabled successfully', {
      mfaEnabled: true,
      backupCodes,
    });
  } catch (err) {
    return next(err);
  }
}

export async function disableMfa(req, res, next) {
  try {
    const { currentPassword, code } = req.body;
    const user = await prisma.user.findUnique({ where: { id: req.user.id } });
    if (!user) throw unauthorized('User not found');

    const matches = await verifyPassword(user.passwordHash, currentPassword);
    if (!matches) {
      throw badRequest('Current password is incorrect', null, 'INVALID_CURRENT_PASSWORD');
    }

    const secret = user.mfaSecret ? decryptSecret(user.mfaSecret) : null;
    const validTotp = secret ? verifyTotpCode(secret, code) : false;
    const backupHashes = Array.isArray(user.mfaBackupCodes) ? user.mfaBackupCodes : [];
    const validBackup = backupHashes.includes(sha256(code.trim().toUpperCase()));

    if (!validTotp && !validBackup) {
      throw badRequest('Invalid authenticator or backup code', null, 'INVALID_MFA_CODE');
    }

    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: user.id },
        data: {
          mfaEnabled: false,
          mfaSecret: null,
          mfaBackupCodes: null,
        },
      });

      await recordAuditLog(tx, {
        actorId: user.id,
        action: 'MFA_DISABLED',
        entityType: 'User',
        entityId: user.id,
        req,
      });

      await recordSecurityEvent(tx, {
        userId: user.id,
        eventType: 'MFA_DISABLED',
        severity: 'MEDIUM',
        req,
      });
    });

    return sendSuccess(res, 200, 'Multi-factor authentication disabled', { mfaEnabled: false });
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
        session: true,
        user: {
          include: USER_SESSION_INCLUDE,
        },
      },
    });

    if (!storedToken) {
      if (payload.fam) {
        await prisma.refreshToken.updateMany({
          where: { familyId: payload.fam, revokedAt: null },
          data: { revokedAt: new Date() },
        });
        await prisma.session.updateMany({
          where: { familyId: payload.fam, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }
      clearAuthCookies(res);
      throw unauthorized('Session is no longer valid. Please sign in again.', 'REFRESH_NOT_FOUND');
    }

    // Refresh-token reuse detection
    if (storedToken.revokedAt !== null || (storedToken.session && storedToken.session.revokedAt !== null)) {
      await prisma.$transaction(async (tx) => {
        await tx.refreshToken.updateMany({
          where: { familyId: storedToken.familyId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
        await tx.session.updateMany({
          where: { familyId: storedToken.familyId, revokedAt: null },
          data: { revokedAt: new Date() },
        });

        await recordSecurityEvent(tx, {
          userId: storedToken.userId,
          eventType: 'REFRESH_TOKEN_REUSE_DETECTED',
          severity: 'CRITICAL',
          details: { familyId: storedToken.familyId },
          req,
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
    const sessionId = storedToken.sessionId || payload.sid || null;
    const newRefreshToken = signRefreshToken({
      userId: storedToken.userId,
      tokenId: newTokenId,
      familyId: storedToken.familyId,
      sessionId,
    });
    const newAccessToken = signAccessToken(storedToken.user, sessionId);
    const csrfToken = signCsrfToken();

    await prisma.$transaction(async (tx) => {
      await tx.refreshToken.create({
        data: {
          id: newTokenId,
          userId: storedToken.userId,
          sessionId,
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

      if (sessionId) {
        await tx.session.update({
          where: { id: sessionId },
          data: { lastActiveAt: new Date() },
        }).catch(() => {});
      }
    });

    setAuthCookies(res, {
      accessToken: newAccessToken,
      refreshToken: newRefreshToken,
      csrfToken,
    });

    return sendSuccess(res, 200, 'Session refreshed', {
      user: sanitizeUser(storedToken.user, getPermissionsForRole(storedToken.user.role)),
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
        await prisma.$transaction(async (tx) => {
          await tx.refreshToken.updateMany({
            where: { familyId: tokenRecord.familyId, revokedAt: null },
            data: { revokedAt: new Date() },
          });
          await tx.session.updateMany({
            where: { familyId: tokenRecord.familyId, revokedAt: null },
            data: { revokedAt: new Date() },
          });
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
    user: sanitizeUser(req.user, req.userPermissions || getPermissionsForRole(req.user.role)),
    csrfToken,
  });
}

export async function listMySessions(req, res, next) {
  try {
    const sessions = await prisma.session.findMany({
      where: {
        userId: req.user.id,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      orderBy: { lastActiveAt: 'desc' },
      select: {
        id: true,
        deviceInfo: true,
        ipAddress: true,
        mfaVerified: true,
        lastActiveAt: true,
        expiresAt: true,
        createdAt: true,
      },
    });
    return sendSuccess(res, 200, 'Active sessions retrieved', {
      sessions: sessions.map((s) => ({
        ...s,
        isCurrent: s.id === req.sessionId,
      })),
    });
  } catch (err) {
    return next(err);
  }
}

export async function revokeMySession(req, res, next) {
  try {
    const { id } = req.params;
    const session = await prisma.session.findFirst({
      where: { id, userId: req.user.id, revokedAt: null },
    });
    if (!session) {
      throw badRequest('Active session not found');
    }

    await prisma.$transaction(async (tx) => {
      await tx.session.update({
        where: { id: session.id },
        data: { revokedAt: new Date() },
      });
      await tx.refreshToken.updateMany({
        where: { familyId: session.familyId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await recordAuditLog(tx, {
        actorId: req.user.id,
        action: 'SESSION_REVOKED_SELF',
        entityType: 'Session',
        entityId: session.id,
        req,
      });
    });

    if (session.id === req.sessionId) {
      clearAuthCookies(res);
    }

    return sendSuccess(res, 200, 'Session revoked successfully');
  } catch (err) {
    return next(err);
  }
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

      await tx.refreshToken.updateMany({
        where: { userId: record.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await tx.session.updateMany({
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
      await tx.session.updateMany({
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
      include: USER_SESSION_INCLUDE,
    });

    const { csrfToken } = await issueSessionForUser(updatedUser, req, res);
    return sendSuccess(res, 200, 'Password updated successfully', {
      user: sanitizeUser(updatedUser, getPermissionsForRole(updatedUser.role)),
      csrfToken,
    });
  } catch (err) {
    return next(err);
  }
}
