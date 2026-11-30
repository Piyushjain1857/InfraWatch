import { prisma } from '../utils/prisma.js';
import { verifyAccessToken } from '../utils/crypto.js';
import { ACCESS_COOKIE } from '../utils/cookies.js';
import { unauthorized, forbidden } from '../utils/errors.js';

export async function authenticate(req, _res, next) {
  try {
    let token = null;
    let authMethod = null;

    if (req.cookies?.[ACCESS_COOKIE]) {
      token = req.cookies[ACCESS_COOKIE];
      authMethod = 'cookie';
    } else if (req.headers.authorization?.startsWith('Bearer ')) {
      token = req.headers.authorization.slice(7).trim();
      authMethod = 'bearer';
    }

    if (!token) {
      throw unauthorized('Authentication required');
    }

    let payload;
    try {
      payload = verifyAccessToken(token);
    } catch {
      throw unauthorized('Authentication session is invalid or expired');
    }

    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        role: true,
        isActive: true,
        departmentId: true,
        department: {
          select: { id: true, name: true, slug: true },
        },
        lastLoginAt: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!user || !user.isActive) {
      throw unauthorized('Account is inactive or no longer valid');
    }

    req.user = user;
    req.authMethod = authMethod;
    next();
  } catch (err) {
    next(err);
  }
}

export function authorizeRoles(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(unauthorized('Authentication required'));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(forbidden('Insufficient permissions for this resource'));
    }
    return next();
  };
}
