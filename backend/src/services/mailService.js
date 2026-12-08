import nodemailer from 'nodemailer';
import { getSmtpConfig } from './settingsService.js';
import { env } from '../config/env.js';
import { AppError } from '../utils/errors.js';

export function isSmtpConfigured(cfg = getSmtpConfig()) {
  return Boolean(cfg.host && cfg.user && cfg.pass);
}

function buildTransporter(cfg) {
  return nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    auth: {
      user: cfg.user,
      pass: cfg.pass,
    },
  });
}

export async function sendMail({ to, subject, html, text }) {
  const cfg = getSmtpConfig();
  if (!isSmtpConfigured(cfg)) {
    throw new AppError(
      400,
      'SMTP is not configured. Please ask an admin to configure the sender email and app password in Admin Settings.',
      'SMTP_NOT_CONFIGURED'
    );
  }

  const transporter = buildTransporter(cfg);
  const from = `"${cfg.fromName}" <${cfg.user}>`;
  const info = await transporter.sendMail({
    from,
    to,
    subject,
    text,
    html,
  });
  return { messageId: info.messageId, accepted: info.accepted };
}

export async function sendTestEmail(to) {
  return sendMail({
    to,
    subject: 'LifeFlow SMTP Configuration Test',
    text: 'Your LifeFlow SMTP settings (sender email & app password) are working properly!',
    html: `
      <div style="font-family: Arial, sans-serif; padding: 20px; color: #1e293b;">
        <h2 style="color: #6366f1;">LifeFlow SMTP Test Successful</h2>
        <p>Your sender email address and app password are configured properly.</p>
        <p style="font-size: 12px; color: #64748b;">Sent from LifeFlow Admin Configuration</p>
      </div>
    `,
  });
}

export async function sendPasswordResetEmail({ to, name, resetToken }) {
  const resetUrl = `${env.frontendUrl.replace(/\/$/, '')}/reset-password?token=${encodeURIComponent(resetToken)}`;
  return sendMail({
    to,
    subject: 'LifeFlow Password Reset Request',
    text: `Hi ${name},\n\nUse this link to reset your LifeFlow password: ${resetUrl}\n\nThis link expires soon. If you did not request this, ignore this email.`,
    html: `
      <div style="font-family: Arial, sans-serif; padding: 20px; color: #1e293b;">
        <h2 style="color: #6366f1;">Reset Your LifeFlow Password</h2>
        <p>Hi ${name},</p>
        <p>Click the button below to reset your password:</p>
        <p><a href="${resetUrl}" style="display:inline-block;padding:10px 18px;background:#6366f1;color:#fff;text-decoration:none;border-radius:6px;">Reset Password</a></p>
        <p style="font-size:13px;color:#475569;">Or copy this token: <code>${resetToken}</code></p>
      </div>
    `,
  });
}

export async function sendReminderEmail({ to, name, title, message }) {
  return sendMail({
    to,
    subject: `LifeFlow Reminder: ${title}`,
    text: `Hi ${name},\n\n${title}\n${message}`,
    html: `
      <div style="font-family: Arial, sans-serif; padding: 20px; color: #1e293b;">
        <h3 style="color: #6366f1;">LifeFlow Reminder</h3>
        <p><strong>${title}</strong></p>
        <p>${message}</p>
      </div>
    `,
  });
}
