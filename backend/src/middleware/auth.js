import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { getDb } from '../config/db.js';
import { AppError } from '../utils/errors.js';

export function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const match = header.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    return next(new AppError(401, 'Authentication required', 'UNAUTHORIZED'));
  }

  const token = match[1];
  let payload;
  try {
    payload = jwt.verify(token, env.jwtAccessSecret);
  } catch {
    return next(new AppError(401, 'Invalid or expired access token', 'TOKEN_EXPIRED'));
  }

  if (payload.type !== 'access' || !payload.sub) {
    return next(new AppError(401, 'Invalid access token', 'UNAUTHORIZED'));
  }

  const db = getDb();
  const userRow = db
    .prepare('SELECT user_id, role, is_active, timezone, gamification_enabled FROM users WHERE user_id = ?')
    .get(Number(payload.sub));

  if (!userRow) {
    return next(new AppError(401, 'Account not found', 'UNAUTHORIZED'));
  }
  if (!userRow.is_active) {
    return next(new AppError(403, 'Account is disabled', 'ACCOUNT_DISABLED'));
  }

  req.user = {
    userId: userRow.user_id,
    role: userRow.role,
    timezone: userRow.timezone || 'UTC',
    gamificationEnabled: Boolean(userRow.gamification_enabled),
  };
  return next();
}

export function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'admin') {
    return next(new AppError(403, 'Administrator privileges required', 'FORBIDDEN'));
  }
  return next();
}
