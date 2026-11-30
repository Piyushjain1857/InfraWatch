import nodemailer from 'nodemailer';
import { env } from '../utils/env.js';
import { logger } from '../utils/logger.js';

let transporter = null;

function getTransporter() {
  if (!env.SMTP_HOST) return null;
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_PORT === 465,
      auth: env.SMTP_USER
        ? {
            user: env.SMTP_USER,
            pass: env.SMTP_PASSWORD,
          }
        : undefined,
    });
  }
  return transporter;
}

export async function sendPasswordResetEmail({ to, fullName, resetUrl }) {
  const mailer = getTransporter();
  if (!mailer) {
    logger.info('SMTP not configured; password reset dispatch skipped in non-SMTP environment', {
      recipient: to,
      ...(env.NODE_ENV === 'development' ? { devResetHintAvailable: true } : {}),
    });
    return { delivered: false };
  }

  await mailer.sendMail({
    from: env.SMTP_FROM,
    to,
    subject: 'InfraWatch — Password Reset Instructions',
    text: `Hello ${fullName},\n\nWe received a request to reset your InfraWatch account password.\nOpen the link below within 30 minutes to choose a new password:\n\n${resetUrl}\n\nIf you did not request this, you may safely ignore this email.`,
    html: `<p>Hello ${escapeHtml(fullName)},</p>
<p>We received a request to reset your InfraWatch account password. Click the link below within 30 minutes to choose a new password:</p>
<p><a href="${escapeHtml(resetUrl)}">Reset InfraWatch Password</a></p>
<p>If you did not request this, you may safely ignore this email.</p>`,
  });

  return { delivered: true };
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
