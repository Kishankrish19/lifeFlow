import { getDb } from '../config/db.js';
import { decrypt } from './cryptoService.js';
import { AppError } from '../utils/errors.js';
import { nowIso } from '../utils/dates.js';

function maskEmail(email) {
  const [local, domain] = String(email).split('@');
  if (!domain) return '***';
  const visible = local.slice(0, 2);
  return `${visible}${'*'.repeat(Math.max(2, local.length - 2))}@${domain}`;
}

export function listUsersForAdmin() {
  const db = getDb();
  const rows = db
    .prepare('SELECT user_id, name_enc, email_enc, role, is_active, created_at FROM users ORDER BY user_id ASC')
    .all();
  return rows.map((r) => ({
    userId: r.user_id,
    name: decrypt(r.name_enc),
    emailMasked: maskEmail(decrypt(r.email_enc)),
    role: r.role,
    isActive: Boolean(r.is_active),
    createdAt: r.created_at,
  }));
}

export function updateUserAdminFlags(adminUserId, targetUserId, { role, isActive }) {
  const db = getDb();
  const target = db.prepare('SELECT * FROM users WHERE user_id = ?').get(targetUserId);
  if (!target) throw new AppError(404, 'User not found', 'NOT_FOUND');

  if (Number(adminUserId) === Number(targetUserId) && (isActive === false || (role && role !== 'admin'))) {
    throw new AppError(400, 'You cannot deactivate or demote your own admin account', 'SELF_MODIFICATION_BLOCKED');
  }

  const nextRole = role === 'admin' || role === 'user' ? role : target.role;
  const nextActive = isActive !== undefined ? (isActive ? 1 : 0) : target.is_active;

  db.prepare('UPDATE users SET role = ?, is_active = ?, updated_at = ? WHERE user_id = ?').run(
    nextRole,
    nextActive,
    nowIso(),
    targetUserId
  );

  const updated = db
    .prepare('SELECT user_id, name_enc, email_enc, role, is_active, created_at FROM users WHERE user_id = ?')
    .get(targetUserId);

  return {
    userId: updated.user_id,
    name: decrypt(updated.name_enc),
    emailMasked: maskEmail(decrypt(updated.email_enc)),
    role: updated.role,
    isActive: Boolean(updated.is_active),
    createdAt: updated.created_at,
  };
}
