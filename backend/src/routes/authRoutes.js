import { Router } from 'express';
import {
  changePassword,
  disableMfa,
  enableMfa,
  forgotPassword,
  getCsrfToken,
  getMe,
  listMySessions,
  login,
  logout,
  refresh,
  register,
  resetPassword,
  revokeMySession,
  setupMfa,
  verifyMfaLogin,
} from '../controllers/authController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { validateBody, validateParams } from '../middleware/validate.js';
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  mfaDisableSchema,
  mfaVerifyCodeSchema,
  mfaVerifyLoginSchema,
  registerSchema,
  resetPasswordSchema,
} from '../validators/authValidators.js';
import { uuidParamSchema } from '../validators/complaintValidators.js';

export function createAuthRouter(authLimiter) {
  const router = Router();

  router.get('/csrf-token', getCsrfToken);
  router.post('/register', authLimiter, validateBody(registerSchema), register);
  router.post('/login', authLimiter, validateBody(loginSchema), login);
  router.post('/mfa/verify-login', authLimiter, validateBody(mfaVerifyLoginSchema), verifyMfaLogin);
  router.post('/logout', logout);
  router.post('/refresh', refresh);
  router.post('/forgot-password', authLimiter, validateBody(forgotPasswordSchema), forgotPassword);
  router.post('/reset-password', authLimiter, validateBody(resetPasswordSchema), resetPassword);

  router.post('/change-password', authenticate, validateBody(changePasswordSchema), changePassword);
  router.get('/me', authenticate, getMe);
  router.post('/mfa/setup', authenticate, setupMfa);
  router.post('/mfa/enable', authenticate, validateBody(mfaVerifyCodeSchema), enableMfa);
  router.post('/mfa/disable', authenticate, validateBody(mfaDisableSchema), disableMfa);
  router.get('/sessions', authenticate, listMySessions);
  router.delete('/sessions/:id', authenticate, validateParams(uuidParamSchema), revokeMySession);

  return router;
}
