import { Router } from 'express';
import {
  changePassword,
  forgotPassword,
  getCsrfToken,
  getMe,
  login,
  logout,
  refresh,
  register,
  resetPassword,
} from '../controllers/authController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { validateBody } from '../middleware/validate.js';
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
} from '../validators/authValidators.js';

export function createAuthRouter(authLimiter) {
  const router = Router();

  router.get('/csrf-token', getCsrfToken);
  router.post('/register', authLimiter, validateBody(registerSchema), register);
  router.post('/login', authLimiter, validateBody(loginSchema), login);
  router.post('/logout', logout);
  router.post('/refresh', refresh);
  router.post('/forgot-password', authLimiter, validateBody(forgotPasswordSchema), forgotPassword);
  router.post('/reset-password', authLimiter, validateBody(resetPasswordSchema), resetPassword);
  router.post('/change-password', authenticate, validateBody(changePasswordSchema), changePassword);
  router.get('/me', authenticate, getMe);

  return router;
}
