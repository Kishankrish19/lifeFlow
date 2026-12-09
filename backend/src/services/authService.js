import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { getDb, withTransaction } from '../config/db.js';
import { env } from '../config/env.js';
import {
  blindIndex,
  decrypt,
  decryptJson,
  encrypt,
  encryptJson,
  generateOpaqueToken,
  hashToken,
} from './cryptoService.js';
import { getRawSetting } from './settingsService.js';
import { isSmtpConfigured, sendPasswordResetEmail } from './mailService.js';
import { AppError } from '../utils/errors.js';
import { nowIso, parseTtlToSeconds } from '../utils/dates.js';

const DEFAULT_NOTIFICATION_PREFS = {
  inAppReminders: true,
  emailReminders: false,
  eventLeadMinutes: 15,
  overdueAlerts: true,
  habitReminders: true,
  goalDeadlineAlerts: true,
};

function serializeUserRow(row) {
  if (!row) return null;
  return {
    userId: row.user_id,
    name: decrypt(row.name_enc),
    email: decrypt(row.email_enc),
    role: row.role,
    isActive: Boolean(row.is_active),
    avatarUrl: decrypt(row.avatar_url_enc) || '',
    theme: row.theme,
    timezone: row.timezone,
    notificationPrefs: decryptJson(row.notification_prefs_enc, DEFAULT_NOTIFICATION_PREFS),
    gamificationEnabled: Boolean(row.gamification_enabled),
    points: row.points,
    createdAt: row.created_at,
  };
}

function issueTokenPair(userRow, { deviceName = 'Unknown Device', platform = 'web', existingFamilyId = null } = {}) {
  const db = getDb();
  const accessTtl = getRawSetting('jwt_access_ttl') || env.jwtAccessTtl;
  const refreshTtl = getRawSetting('jwt_refresh_ttl') || env.jwtRefreshTtl;
  const accessSeconds = parseTtlToSeconds(accessTtl, 900);
  const refreshSeconds = parseTtlToSeconds(refreshTtl, 7 * 86400);

  const accessToken = jwt.sign(
    { sub: String(userRow.user_id), role: userRow.role, type: 'access' },
    env.jwtAccessSecret,
    { expiresIn: accessSeconds }
  );

  const jti = crypto.randomUUID();
  const familyId = existingFamilyId || crypto.randomUUID();
  const refreshToken = jwt.sign(
    { sub: String(userRow.user_id), jti, familyId, type: 'refresh' },
    env.jwtRefreshSecret,
    { expiresIn: refreshSeconds }
  );

  const now = nowIso();
  const expiresAt = new Date(Date.now() + refreshSeconds * 1000).toISOString();

  db.prepare(`
    INSERT INTO refresh_tokens (user_id, jti, family_id, token_hash, device_name, platform, expires_at, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    userRow.user_id,
    jti,
    familyId,
    hashToken(refreshToken),
    String(deviceName || 'Unknown Device').slice(0, 120),
    ['web', 'android', 'ios'].includes(platform) ? platform : 'web',
    expiresAt,
    now
  );

  return {
    accessToken,
    refreshToken,
    expiresIn: accessSeconds,
    refreshExpiresIn: refreshSeconds,
    jti,
    familyId,
  };
}

export async function registerUser({
  name,
  email,
  password,
  timezone = 'UTC',
  deviceName = 'Web Browser',
  platform = 'web',
}) {
  if (!name || !String(name).trim()) {
    throw new AppError(400, 'Name is required', 'VALIDATION_ERROR');
  }
  const normalizedEmail = String(email || '').trim().toLowerCase();
  if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    throw new AppError(400, 'A valid email address is required', 'VALIDATION_ERROR');
  }
  const minLen = Math.max(6, Number(getRawSetting('min_password_length') || 8));
  if (!password || String(password).length < minLen) {
    throw new AppError(400, `Password must be at least ${minLen} characters`, 'VALIDATION_ERROR');
  }

  const db = getDb();
  const countRow = db.prepare('SELECT COUNT(*) AS total FROM users').get();
  const isFirstUser = countRow.total === 0;

  if (!isFirstUser && !getRawSetting('allow_registration')) {
    throw new AppError(403, 'New registrations are currently disabled by the administrator', 'REGISTRATION_DISABLED');
  }

  const emailHash = blindIndex(normalizedEmail);
  const existing = db.prepare('SELECT user_id FROM users WHERE email_hmac = ?').get(emailHash);
  if (existing) {
    throw new AppError(409, 'An account with this email already exists', 'EMAIL_EXISTS');
  }

  const passwordHash = await bcrypt.hash(String(password), 10);
  const role = isFirstUser || (env.adminEmail && normalizedEmail === env.adminEmail) ? 'admin' : 'user';
  const defaultTheme = getRawSetting('default_theme') === 'light' ? 'light' : 'dark';
  const gamificationDefault = getRawSetting('gamification_enabled') ? 1 : 0;
  const now = nowIso();

  const userId = withTransaction((tx) => {
    const info = tx
      .prepare(`
        INSERT INTO users (
          name_enc, email_enc, email_hmac, password_hash, role, is_active,
          avatar_url_enc, theme, timezone, notification_prefs_enc, gamification_enabled, points,
          created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, 0, ?, ?)
      `)
      .run(
        encrypt(String(name).trim()),
        encrypt(normalizedEmail),
        emailHash,
        passwordHash,
        role,
        encrypt(''),
        defaultTheme,
        timezone || 'UTC',
        encryptJson(DEFAULT_NOTIFICATION_PREFS),
        gamificationDefault,
        now,
        now
      );

    const createdId = Number(info.lastInsertRowid);
    const defaultCategories = [
      { name: 'Work', color: '#6366f1' },
      { name: 'Personal', color: '#8b5cf6' },
      { name: 'Learning', color: '#0ea5e9' },
      { name: 'Health', color: '#10b981' },
    ];
    const catStmt = tx.prepare(
      'INSERT INTO categories (user_id, category_name_enc, color, created_at) VALUES (?, ?, ?, ?)'
    );
    for (const cat of defaultCategories) {
      catStmt.run(createdId, encrypt(cat.name), cat.color, now);
    }
    return createdId;
  });

  const userRow = db.prepare('SELECT * FROM users WHERE user_id = ?').get(userId);
  const tokens = issueTokenPair(userRow, { deviceName, platform });

  return {
    user: serializeUserRow(userRow),
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
    expiresIn: tokens.expiresIn,
  };
}

export async function loginUser({ email, password, deviceName = 'Web Browser', platform = 'web' }) {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  if (!normalizedEmail || !password) {
    throw new AppError(400, 'Email and password are required', 'VALIDATION_ERROR');
  }

  const db = getDb();
  const userRow = db.prepare('SELECT * FROM users WHERE email_hmac = ?').get(blindIndex(normalizedEmail));
  if (!userRow) {
    throw new AppError(401, 'Invalid email or password', 'INVALID_CREDENTIALS');
  }

  if (!userRow.is_active) {
    throw new AppError(403, 'This account has been deactivated by an administrator', 'ACCOUNT_DISABLED');
  }

  const valid = await bcrypt.compare(String(password), userRow.password_hash);
  if (!valid) {
    throw new AppError(401, 'Invalid email or password', 'INVALID_CREDENTIALS');
  }

  const tokens = issueTokenPair(userRow, { deviceName, platform });
  return {
    user: serializeUserRow(userRow),
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
    expiresIn: tokens.expiresIn,
  };
}

export function refreshSession({ refreshToken, deviceName = 'Unknown Device', platform = 'web' }) {
  if (!refreshToken) {
    throw new AppError(400, 'Refresh token is required', 'VALIDATION_ERROR');
  }

  let payload;
  try {
    payload = jwt.verify(refreshToken, env.jwtRefreshSecret);
  } catch {
    throw new AppError(401, 'Invalid or expired refresh token', 'INVALID_REFRESH_TOKEN');
  }

  if (payload.type !== 'refresh' || !payload.jti) {
    throw new AppError(401, 'Invalid refresh token type', 'INVALID_REFRESH_TOKEN');
  }

  const db = getDb();
  const tokenRow = db.prepare('SELECT * FROM refresh_tokens WHERE jti = ?').get(payload.jti);
  if (!tokenRow || tokenRow.token_hash !== hashToken(refreshToken)) {
    throw new AppError(401, 'Refresh token not recognized', 'INVALID_REFRESH_TOKEN');
  }

  if (tokenRow.revoked_at) {
    // Token reuse detected -> revoke entire token family
    db.prepare('UPDATE refresh_tokens SET revoked_at = ? WHERE family_id = ? AND revoked_at IS NULL').run(
      nowIso(),
      tokenRow.family_id
    );
    throw new AppError(401, 'Refresh token reuse detected. Please log in again.', 'TOKEN_REUSE_DETECTED');
  }

  if (new Date(tokenRow.expires_at) <= new Date()) {
    throw new AppError(401, 'Refresh token has expired', 'REFRESH_TOKEN_EXPIRED');
  }

  const userRow = db.prepare('SELECT * FROM users WHERE user_id = ?').get(tokenRow.user_id);
  if (!userRow || !userRow.is_active) {
    throw new AppError(403, 'User account is inactive', 'ACCOUNT_DISABLED');
  }

  return withTransaction((tx) => {
    const tokens = issueTokenPair(userRow, {
      deviceName: deviceName || tokenRow.device_name,
      platform: platform || tokenRow.platform,
      existingFamilyId: tokenRow.family_id,
    });
    tx.prepare('UPDATE refresh_tokens SET revoked_at = ?, replaced_by_jti = ? WHERE token_id = ?').run(
      nowIso(),
      tokens.jti,
      tokenRow.token_id
    );
    return {
      user: serializeUserRow(userRow),
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      expiresIn: tokens.expiresIn,
    };
  });
}

export function logoutSession({ refreshToken }) {
  if (!refreshToken) return { revoked: false };
  const db = getDb();
  const res = db
    .prepare('UPDATE refresh_tokens SET revoked_at = ? WHERE token_hash = ? AND revoked_at IS NULL')
    .run(nowIso(), hashToken(refreshToken));
  return { revoked: res.changes > 0 };
}

export function logoutAllSessions(userId) {
  const db = getDb();
  const res = db
    .prepare('UPDATE refresh_tokens SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL')
    .run(nowIso(), userId);
  return { revokedCount: res.changes };
}

export function getUserProfile(userId) {
  const db = getDb();
  const row = db.prepare('SELECT * FROM users WHERE user_id = ?').get(userId);
  if (!row) throw new AppError(404, 'User not found', 'NOT_FOUND');
  return serializeUserRow(row);
}

export function updateUserProfile(userId, updates) {
  const db = getDb();
  const row = db.prepare('SELECT * FROM users WHERE user_id = ?').get(userId);
  if (!row) throw new AppError(404, 'User not found', 'NOT_FOUND');

  const current = serializeUserRow(row);
  const nextName = updates.name !== undefined ? String(updates.name).trim() : current.name;
  if (!nextName) throw new AppError(400, 'Name cannot be empty', 'VALIDATION_ERROR');

  const nextTheme = updates.theme === 'light' || updates.theme === 'dark' ? updates.theme : current.theme;
  const nextTimezone = updates.timezone ? String(updates.timezone).trim() : current.timezone;
  const nextAvatar = updates.avatarUrl !== undefined ? String(updates.avatarUrl).trim() : current.avatarUrl;
  const nextPrefs = updates.notificationPrefs
    ? { ...current.notificationPrefs, ...updates.notificationPrefs }
    : current.notificationPrefs;
  const nextGamification =
    updates.gamificationEnabled !== undefined
      ? updates.gamificationEnabled
        ? 1
        : 0
      : row.gamification_enabled;

  db.prepare(`
    UPDATE users
    SET name_enc = ?, avatar_url_enc = ?, theme = ?, timezone = ?,
        notification_prefs_enc = ?, gamification_enabled = ?, updated_at = ?
    WHERE user_id = ?
  `).run(
    encrypt(nextName),
    encrypt(nextAvatar),
    nextTheme,
    nextTimezone,
    encryptJson(nextPrefs),
    nextGamification,
    nowIso(),
    userId
  );

  return getUserProfile(userId);
}

export async function changeUserPassword(userId, { currentPassword, newPassword }) {
  if (!currentPassword || !newPassword || String(newPassword).length < 8) {
    throw new AppError(400, 'Current password and a new password (min 8 chars) are required', 'VALIDATION_ERROR');
  }
  const db = getDb();
  const row = db.prepare('SELECT * FROM users WHERE user_id = ?').get(userId);
  if (!row) throw new AppError(404, 'User not found', 'NOT_FOUND');

  const valid = await bcrypt.compare(String(currentPassword), row.password_hash);
  if (!valid) {
    throw new AppError(401, 'Current password is incorrect', 'INVALID_CREDENTIALS');
  }

  const nextHash = await bcrypt.hash(String(newPassword), 10);
  db.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE user_id = ?').run(
    nextHash,
    nowIso(),
    userId
  );
  return { updated: true };
}

export async function requestPasswordReset(email) {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  if (!normalizedEmail) {
    throw new AppError(400, 'Email is required', 'VALIDATION_ERROR');
  }

  const db = getDb();
  const row = db.prepare('SELECT * FROM users WHERE email_hmac = ?').get(blindIndex(normalizedEmail));
  if (!row || !row.is_active) {
    return {
      sent: true,
      message: 'If an account matches that email, a password reset link has been sent.',
    };
  }

  const rawToken = generateOpaqueToken(32);
  const ttlMinutes = Math.max(5, Number(getRawSetting('password_reset_ttl_minutes') || 30));
  const expiresAt = new Date(Date.now() + ttlMinutes * 60 * 1000).toISOString();

  db.prepare(
    'INSERT INTO password_resets (user_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?)'
  ).run(row.user_id, hashToken(rawToken), expiresAt, nowIso());

  const userName = decrypt(row.name_enc);
  if (isSmtpConfigured()) {
    await sendPasswordResetEmail({ to: normalizedEmail, name: userName, resetToken: rawToken });
    return {
      sent: true,
      message: 'If an account matches that email, a password reset link has been sent.',
    };
  }

  const response = {
    sent: false,
    message: 'SMTP is not configured in Admin Settings yet.',
  };
  if (env.nodeEnv !== 'production') {
    response.devResetToken = rawToken;
  }
  return response;
}

export async function resetPasswordWithToken({ token, newPassword }) {
  if (!token || !newPassword || String(newPassword).length < 8) {
    throw new AppError(400, 'Valid reset token and new password (min 8 chars) are required', 'VALIDATION_ERROR');
  }

  const db = getDb();
  const resetRow = db
    .prepare('SELECT * FROM password_resets WHERE token_hash = ?')
    .get(hashToken(token));

  if (!resetRow || resetRow.used_at || new Date(resetRow.expires_at) <= new Date()) {
    throw new AppError(400, 'Reset token is invalid or has expired', 'INVALID_RESET_TOKEN');
  }

  const nextHash = await bcrypt.hash(String(newPassword), 10);
  const now = nowIso();

  withTransaction((tx) => {
    tx.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE user_id = ?').run(
      nextHash,
      now,
      resetRow.user_id
    );
    tx.prepare('UPDATE password_resets SET used_at = ? WHERE reset_id = ?').run(now, resetRow.reset_id);
    tx.prepare('UPDATE refresh_tokens SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL').run(
      now,
      resetRow.user_id
    );
  });

  return { reset: true };
}
