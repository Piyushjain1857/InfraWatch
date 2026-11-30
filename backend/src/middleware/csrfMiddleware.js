import { env } from '../utils/env.js';
import { verifyCsrfTokenPair } from '../utils/crypto.js';
import { ACCESS_COOKIE, CSRF_COOKIE, REFRESH_COOKIE } from '../utils/cookies.js';
import { forbidden } from '../utils/errors.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export function csrfProtection(req, _res, next) {
  if (SAFE_METHODS.has(req.method)) {
    return next();
  }

  const origin = req.get('origin');
  if (origin && !env.ALLOWED_ORIGINS.includes(origin)) {
    return next(forbidden('Cross-origin request blocked by CSRF policy', 'CSRF_ORIGIN_MISMATCH'));
  }

  const usesAuthCookie = Boolean(
    req.cookies?.[ACCESS_COOKIE] || req.cookies?.[REFRESH_COOKIE]
  );

  // Enforce CSRF double-submit verification for any state-changing request carrying auth cookies
  if (usesAuthCookie) {
    const cookieCsrf = req.cookies?.[CSRF_COOKIE];
    const headerCsrf = req.get('x-csrf-token');

    if (!verifyCsrfTokenPair(cookieCsrf, headerCsrf)) {
      return next(forbidden('Invalid or missing CSRF token', 'CSRF_INVALID'));
    }
  }

  return next();
}
