import { env } from './env.js';
import { ACCESS_TOKEN_TTL_SECONDS, REFRESH_TOKEN_TTL_MS } from './crypto.js';

export const ACCESS_COOKIE = 'iw_access';
export const REFRESH_COOKIE = 'iw_refresh';
export const CSRF_COOKIE = 'iw_csrf';

function baseCookieOptions() {
  const isProd = env.NODE_ENV === 'production';
  const sameSite = env.COOKIE_SAME_SITE || (isProd ? 'none' : 'lax');
  return {
    httpOnly: true,
    secure: isProd || sameSite === 'none',
    sameSite,
  };
}

export function setAuthCookies(res, { accessToken, refreshToken, csrfToken }) {
  const base = baseCookieOptions();

  res.cookie(ACCESS_COOKIE, accessToken, {
    ...base,
    path: '/',
    maxAge: ACCESS_TOKEN_TTL_SECONDS * 1000,
  });

  res.cookie(REFRESH_COOKIE, refreshToken, {
    ...base,
    path: '/api/v1/auth',
    maxAge: REFRESH_TOKEN_TTL_MS,
  });

  if (csrfToken) {
    res.cookie(CSRF_COOKIE, csrfToken, {
      ...base,
      path: '/',
      maxAge: REFRESH_TOKEN_TTL_MS,
    });
  }
}

export function setCsrfCookie(res, csrfToken) {
  const base = baseCookieOptions();
  res.cookie(CSRF_COOKIE, csrfToken, {
    ...base,
    path: '/',
    maxAge: REFRESH_TOKEN_TTL_MS,
  });
}

export function clearAuthCookies(res) {
  const base = baseCookieOptions();
  res.clearCookie(ACCESS_COOKIE, { ...base, path: '/' });
  res.clearCookie(REFRESH_COOKIE, { ...base, path: '/api/v1/auth' });
}
