import { getDb } from '../config/db.js';
import { decrypt } from './cryptoService.js';
import { getAllSettings } from './settingsService.js';
import { isSmtpConfigured } from './mailService.js';
import { AppError } from '../utils/errors.js';
import { nowIso } from '../utils/dates.js';

function maskEmail(email) {
  const [local, domain] = String(email).split('@');
  if (!domain) return '***';
  const visible = local.slice(0, 2);
  return `${visible}${'*'.repeat(Math.max(2, local.length - 2))}@${domain}`;
}

export function getAdminSystemOverview() {
  const db = getDb();
  const settings = getAllSettings({ includeSecrets: false });
  const now = nowIso();
  const last24h = new Date(Date.now() - 24 * 3600 * 1000).toISOString();

  const userStats = db
    .prepare(`
      SELECT
        COUNT(*) AS totalUsers,
        SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END) AS activeUsers,
        SUM(CASE WHEN role = 'admin' THEN 1 ELSE 0 END) AS adminUsers
      FROM users
    `)
    .get();

  const records = {
    tasks: db.prepare('SELECT COUNT(*) AS cnt FROM tasks').get().cnt,
    events: db.prepare('SELECT COUNT(*) AS cnt FROM events').get().cnt,
    habits: db.prepare('SELECT COUNT(*) AS cnt FROM habits').get().cnt,
    goals: db.prepare('SELECT COUNT(*) AS cnt FROM goals').get().cnt,
    notes: db.prepare('SELECT COUNT(*) AS cnt FROM notes').get().cnt,
    journalEntries: db.prepare('SELECT COUNT(*) AS cnt FROM journal_entries').get().cnt,
    focusSessions: db.prepare('SELECT COUNT(*) AS cnt FROM focus_sessions').get().cnt,
    notifications: db.prepare('SELECT COUNT(*) AS cnt FROM notifications').get().cnt,
  };
  const totalEncryptedRecords = Object.values(records).reduce((a, b) => a + b, 0);

  const activeSessions = db
    .prepare('SELECT COUNT(*) AS cnt FROM refresh_tokens WHERE revoked_at IS NULL AND expires_at > ?')
    .get(now).cnt;

  const activeMcpTokens = db
    .prepare('SELECT COUNT(*) AS cnt FROM mcp_tokens WHERE is_active = 1')
    .get().cnt;

  const mcpAuditStats = db
    .prepare(`
      SELECT
        COUNT(*) AS totalCalls,
        SUM(CASE WHEN status = 'success' THEN 1 ELSE 0 END) AS successCalls,
        SUM(CASE WHEN status = 'denied' THEN 1 ELSE 0 END) AS deniedCalls,
        SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END) AS calls24h
      FROM mcp_audit_logs
    `)
    .get(last24h);

  return {
    users: {
      total: userStats.totalUsers || 0,
      active: userStats.activeUsers || 0,
      admins: userStats.adminUsers || 0,
    },
    records: {
      ...records,
      totalEncryptedRecords,
    },
    security: {
      encryptionAlgorithm: 'AES-256-GCM + HMAC-SHA256',
      activeRefreshSessions: activeSessions,
      smtpConfigured: isSmtpConfigured(),
      maintenanceMode: Boolean(settings.maintenance_mode),
    },
    aiAndMcp: {
      mcpEnabled: Boolean(settings.mcp_enabled),
      mcpAllowWrites: Boolean(settings.mcp_allow_writes),
      mcpAllowBulk: Boolean(settings.mcp_allow_bulk),
      mcpAllowDeletes: Boolean(settings.mcp_allow_deletes),
      aiPlannerEnabled: Boolean(settings.ai_planner_enabled),
      aiProvider: settings.ai_provider || 'builtin',
      activeMcpTokens,
      totalCalls: mcpAuditStats.totalCalls || 0,
      successCalls: mcpAuditStats.successCalls || 0,
      deniedCalls: mcpAuditStats.deniedCalls || 0,
      calls24h: mcpAuditStats.calls24h || 0,
    },
  };
}

export function listUsersForAdmin() {
  const db = getDb();
  const now = nowIso();
  const rows = db
    .prepare(`
      SELECT
        u.user_id, u.name_enc, u.email_enc, u.role, u.is_active, u.points, u.created_at,
        (SELECT COUNT(*) FROM tasks t WHERE t.user_id = u.user_id) AS tasks_count,
        (SELECT COUNT(*) FROM refresh_tokens rt WHERE rt.user_id = u.user_id AND rt.revoked_at IS NULL AND rt.expires_at > ?) AS active_sessions
      FROM users u
      ORDER BY u.user_id ASC
    `)
    .all(now);
  return rows.map((r) => ({
    userId: r.user_id,
    name: decrypt(r.name_enc),
    emailMasked: maskEmail(decrypt(r.email_enc)),
    role: r.role,
    isActive: Boolean(r.is_active),
    points: r.points || 0,
    tasksCount: r.tasks_count || 0,
    activeSessions: r.active_sessions || 0,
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

  return listUsersForAdmin().find((u) => u.userId === Number(targetUserId));
}
