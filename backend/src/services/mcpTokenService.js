import { getDb } from '../config/db.js';
import { decrypt, decryptJson, encrypt, encryptJson, generateOpaqueToken, hashToken } from './cryptoService.js';
import { getRawSetting, MCP_RESOURCE_MODULES } from './settingsService.js';
import { AppError } from '../utils/errors.js';
import { nowIso } from '../utils/dates.js';

export const ALL_MCP_MODULES = MCP_RESOURCE_MODULES;

const rateBuckets = new Map();

export function listMcpTokens(userId) {
  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM mcp_tokens WHERE user_id = ? ORDER BY created_at DESC')
    .all(userId);
  return rows.map((r) => ({
    mcpTokenId: r.mcp_token_id,
    userId: r.user_id,
    name: decrypt(r.name_enc),
    tokenPrefix: r.token_prefix,
    canWrite: Boolean(r.can_write),
    allowedModules: decryptJson(r.allowed_modules_enc, ALL_MCP_MODULES),
    isActive: Boolean(r.is_active),
    lastUsedAt: r.last_used_at,
    createdAt: r.created_at,
  }));
}

export function listAllMcpTokensForAdmin() {
  const db = getDb();
  const rows = db
    .prepare(`
      SELECT mt.*, u.name_enc AS user_name_enc
      FROM mcp_tokens mt
      JOIN users u ON u.user_id = mt.user_id
      ORDER BY mt.created_at DESC
    `)
    .all();
  return rows.map((r) => ({
    mcpTokenId: r.mcp_token_id,
    userId: r.user_id,
    userName: decrypt(r.user_name_enc),
    name: decrypt(r.name_enc),
    tokenPrefix: r.token_prefix,
    canWrite: Boolean(r.can_write),
    allowedModules: decryptJson(r.allowed_modules_enc, ALL_MCP_MODULES),
    isActive: Boolean(r.is_active),
    lastUsedAt: r.last_used_at,
    createdAt: r.created_at,
  }));
}

export function revokeMcpTokenAsAdmin(mcpTokenId) {
  const db = getDb();
  const res = db.prepare('UPDATE mcp_tokens SET is_active = 0 WHERE mcp_token_id = ?').run(mcpTokenId);
  if (res.changes === 0) throw new AppError(404, 'MCP token not found', 'NOT_FOUND');
  return { revoked: true };
}

export function createMcpToken(userId, { name, canWrite = false, allowedModules = ALL_MCP_MODULES }) {
  if (!name || !String(name).trim()) {
    throw new AppError(400, 'Token name is required', 'VALIDATION_ERROR');
  }
  const cleanModules = Array.isArray(allowedModules)
    ? allowedModules.filter((m) => ALL_MCP_MODULES.includes(m))
    : ALL_MCP_MODULES;

  const rawToken = `lf_mcp_${generateOpaqueToken(24)}`;
  const prefix = rawToken.slice(0, 14);
  const now = nowIso();
  const db = getDb();

  const info = db
    .prepare(`
      INSERT INTO mcp_tokens (user_id, name_enc, token_prefix, token_hash, can_write, allowed_modules_enc, is_active, created_at)
      VALUES (?, ?, ?, ?, ?, ?, 1, ?)
    `)
    .run(
      userId,
      encrypt(String(name).trim()),
      prefix,
      hashToken(rawToken),
      canWrite ? 1 : 0,
      encryptJson(cleanModules.length ? cleanModules : ALL_MCP_MODULES),
      now
    );

  return {
    mcpTokenId: Number(info.lastInsertRowid),
    name: String(name).trim(),
    tokenPrefix: prefix,
    rawToken,
    canWrite: Boolean(canWrite),
    allowedModules: cleanModules.length ? cleanModules : ALL_MCP_MODULES,
    createdAt: now,
  };
}

export function updateMcpToken(userId, mcpTokenId, { canWrite, allowedModules, isActive }) {
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM mcp_tokens WHERE mcp_token_id = ? AND user_id = ?')
    .get(mcpTokenId, userId);
  if (!row) throw new AppError(404, 'MCP token not found', 'NOT_FOUND');

  const nextWrite = canWrite !== undefined ? (canWrite ? 1 : 0) : row.can_write;
  const nextActive = isActive !== undefined ? (isActive ? 1 : 0) : row.is_active;
  const nextModules = allowedModules !== undefined
    ? allowedModules.filter((m) => ALL_MCP_MODULES.includes(m))
    : decryptJson(row.allowed_modules_enc, ALL_MCP_MODULES);

  db.prepare(
    'UPDATE mcp_tokens SET can_write = ?, allowed_modules_enc = ?, is_active = ? WHERE mcp_token_id = ? AND user_id = ?'
  ).run(nextWrite, encryptJson(nextModules), nextActive, mcpTokenId, userId);

  return listMcpTokens(userId).find((t) => t.mcpTokenId === Number(mcpTokenId));
}

export function deleteMcpToken(userId, mcpTokenId) {
  const db = getDb();
  const res = db
    .prepare('DELETE FROM mcp_tokens WHERE mcp_token_id = ? AND user_id = ?')
    .run(mcpTokenId, userId);
  if (res.changes === 0) throw new AppError(404, 'MCP token not found', 'NOT_FOUND');
  return { deleted: true };
}

export function resolveMcpToken(rawToken) {
  if (!rawToken) return null;
  const db = getDb();
  const row = db
    .prepare(`
      SELECT mt.*, u.timezone, u.is_active AS user_active
      FROM mcp_tokens mt
      JOIN users u ON u.user_id = mt.user_id
      WHERE mt.token_hash = ?
    `)
    .get(hashToken(rawToken));

  if (!row || !row.is_active || !row.user_active) return null;

  db.prepare('UPDATE mcp_tokens SET last_used_at = ? WHERE mcp_token_id = ?').run(nowIso(), row.mcp_token_id);

  return {
    mcpTokenId: row.mcp_token_id,
    userId: row.user_id,
    timezone: row.timezone || 'UTC',
    canWrite: Boolean(row.can_write),
    allowedModules: decryptJson(row.allowed_modules_enc, ALL_MCP_MODULES),
  };
}

function checkRateLimit(mcpTokenId) {
  const limit = Math.max(5, Number(getRawSetting('mcp_rate_limit_per_min') || 60));
  const key = String(mcpTokenId || 'anon');
  const now = Date.now();
  const windowStart = now - 60 * 1000;
  const history = (rateBuckets.get(key) || []).filter((ts) => ts >= windowStart);
  if (history.length >= limit) {
    return false;
  }
  history.push(now);
  rateBuckets.set(key, history);
  return true;
}

export function checkMcpPermission(authContext, { actionType, moduleName, isBulk = false, isDelete = false }) {
  if (!getRawSetting('mcp_enabled')) {
    return { allowed: false, reason: 'MCP server is globally disabled by the administrator.' };
  }

  if (!checkRateLimit(authContext.mcpTokenId)) {
    return { allowed: false, reason: 'MCP rate limit exceeded. Please retry in a minute.' };
  }

  const isCoreSynthesis = moduleName === 'analytics' || moduleName === 'dashboard';
  if (!isCoreSynthesis && !authContext.allowedModules.includes(moduleName)) {
    return { allowed: false, reason: `Module "${moduleName}" is not enabled on this MCP token.` };
  }

  if (actionType === 'read' && !isCoreSynthesis) {
    const readable = getRawSetting('mcp_readable_modules') || ALL_MCP_MODULES;
    if (!readable.includes(moduleName)) {
      return { allowed: false, reason: `Read access to "${moduleName}" is disabled in Admin Settings.` };
    }
  }

  if (actionType === 'write') {
    if (!getRawSetting('mcp_allow_writes')) {
      return { allowed: false, reason: 'AI data modifications are disabled in Admin Settings.' };
    }
    if (!authContext.canWrite) {
      return { allowed: false, reason: 'This MCP token has read-only permissions.' };
    }
    if (!isCoreSynthesis) {
      const writable = getRawSetting('mcp_writable_modules') || [];
      if (!writable.includes(moduleName)) {
        return { allowed: false, reason: `Write access to "${moduleName}" is disabled in Admin Settings.` };
      }
    }
    if (isBulk && !getRawSetting('mcp_allow_bulk')) {
      return { allowed: false, reason: 'AI bulk operations are disabled in Admin Settings.' };
    }
    if (isDelete && !getRawSetting('mcp_allow_deletes')) {
      return { allowed: false, reason: 'Destructive deletes via MCP are disabled in Admin Settings.' };
    }
  }

  return { allowed: true };
}

export function logMcpAudit({ userId, mcpTokenId = null, toolName, actionType, moduleName, summary, status }) {
  const db = getDb();
  db.prepare(`
    INSERT INTO mcp_audit_logs (user_id, mcp_token_id, tool_name, action_type, module_name, summary_enc, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(userId, mcpTokenId, toolName, actionType, moduleName, encrypt(summary || ''), status, nowIso());
}

export function listMcpAuditLogs({ userId = null, status = null, actionType = null, moduleName = null, limit = 80 } = {}) {
  const db = getDb();
  const clauses = [];
  const params = [];

  if (userId) {
    clauses.push('user_id = ?');
    params.push(userId);
  }
  if (status && status !== 'all') {
    clauses.push('status = ?');
    params.push(status);
  }
  if (actionType && actionType !== 'all') {
    clauses.push('action_type = ?');
    params.push(actionType);
  }
  if (moduleName && moduleName !== 'all') {
    clauses.push('module_name = ?');
    params.push(moduleName);
  }

  let query = 'SELECT * FROM mcp_audit_logs';
  if (clauses.length) {
    query += ` WHERE ${clauses.join(' AND ')}`;
  }
  query += ' ORDER BY created_at DESC LIMIT ?';
  params.push(Math.min(300, Number(limit || 80)));

  return db
    .prepare(query)
    .all(...params)
    .map((r) => ({
      logId: r.log_id,
      userId: r.user_id,
      mcpTokenId: r.mcp_token_id,
      toolName: r.tool_name,
      actionType: r.action_type,
      moduleName: r.module_name,
      summary: decrypt(r.summary_enc) || '',
      status: r.status,
      createdAt: r.created_at,
    }));
}
