import { getDb } from '../config/db.js';
import { env } from '../config/env.js';
import { decrypt, encrypt } from './cryptoService.js';
import { nowIso } from '../utils/dates.js';

export const MCP_RESOURCE_MODULES = [
  'tasks',
  'events',
  'habits',
  'goals',
  'notes',
  'journal',
  'categories',
  'notifications',
];

const SETTING_DEFINITIONS = {
  smtp_host: { defaultValue: env.smtp.host || 'smtp.gmail.com', isSecret: false, type: 'string' },
  smtp_port: { defaultValue: String(env.smtp.port || 587), isSecret: false, type: 'number' },
  smtp_secure: { defaultValue: String(Boolean(env.smtp.secure)), isSecret: false, type: 'boolean' },
  smtp_user: { defaultValue: env.smtp.user || '', isSecret: false, type: 'string' },
  smtp_from_name: { defaultValue: env.smtp.fromName || 'LifeFlow', isSecret: false, type: 'string' },
  smtp_pass: { defaultValue: env.smtp.pass || '', isSecret: true, type: 'string' },

  allow_registration: { defaultValue: 'true', isSecret: false, type: 'boolean' },
  jwt_access_ttl: { defaultValue: env.jwtAccessTtl || '15m', isSecret: false, type: 'string' },
  jwt_refresh_ttl: { defaultValue: env.jwtRefreshTtl || '7d', isSecret: false, type: 'string' },
  password_reset_ttl_minutes: { defaultValue: '30', isSecret: false, type: 'number' },
  min_password_length: { defaultValue: '8', isSecret: false, type: 'number' },

  mcp_enabled: { defaultValue: 'true', isSecret: false, type: 'boolean' },
  mcp_allow_writes: { defaultValue: 'false', isSecret: false, type: 'boolean' },
  mcp_allow_bulk: { defaultValue: 'false', isSecret: false, type: 'boolean' },
  mcp_allow_deletes: { defaultValue: 'false', isSecret: false, type: 'boolean' },
  mcp_rate_limit_per_min: { defaultValue: '60', isSecret: false, type: 'number' },
  mcp_readable_modules: {
    defaultValue: JSON.stringify(MCP_RESOURCE_MODULES),
    isSecret: false,
    type: 'json',
  },
  mcp_writable_modules: {
    defaultValue: JSON.stringify(MCP_RESOURCE_MODULES),
    isSecret: false,
    type: 'json',
  },

  ai_planner_enabled: { defaultValue: 'true', isSecret: false, type: 'boolean' },
  ai_provider: { defaultValue: 'builtin', isSecret: false, type: 'string' },
  ai_base_url: { defaultValue: '', isSecret: false, type: 'string' },
  ai_model: { defaultValue: 'gpt-4o-mini', isSecret: false, type: 'string' },
  ai_api_key: { defaultValue: '', isSecret: true, type: 'string' },

  gamification_enabled: { defaultValue: 'true', isSecret: false, type: 'boolean' },
  default_theme: { defaultValue: 'dark', isSecret: false, type: 'string' },
  default_focus_minutes: { defaultValue: '25', isSecret: false, type: 'number' },
  default_break_minutes: { defaultValue: '5', isSecret: false, type: 'number' },
  system_banner: { defaultValue: '', isSecret: false, type: 'string' },
  maintenance_mode: { defaultValue: 'false', isSecret: false, type: 'boolean' },
  cors_origins: {
    defaultValue: JSON.stringify(env.corsOrigins),
    isSecret: false,
    type: 'json',
  },
};

function parseSettingValue(raw, type) {
  if (type === 'boolean') return raw === 'true' || raw === true;
  if (type === 'number') return Number(raw);
  if (type === 'json') {
    try {
      return typeof raw === 'string' ? JSON.parse(raw) : raw;
    } catch {
      return [];
    }
  }
  return raw ?? '';
}

function serializeSettingValue(val, type) {
  if (type === 'json') return JSON.stringify(Array.isArray(val) ? val : []);
  if (type === 'boolean') return String(Boolean(val));
  return String(val ?? '');
}

export function getRawSetting(key) {
  const def = SETTING_DEFINITIONS[key];
  if (!def) return null;

  const db = getDb();
  const row = db
    .prepare('SELECT setting_value_enc FROM system_settings WHERE setting_key = ?')
    .get(key);

  const raw = row ? decrypt(row.setting_value_enc) : def.defaultValue;
  return parseSettingValue(raw, def.type);
}

export function getAllSettings({ includeSecrets = false } = {}) {
  const db = getDb();
  const rows = db
    .prepare('SELECT setting_key, setting_value_enc, is_secret FROM system_settings')
    .all();

  const stored = new Map(rows.map((r) => [r.setting_key, r]));
  const result = {};

  for (const [key, def] of Object.entries(SETTING_DEFINITIONS)) {
    const row = stored.get(key);
    const decrypted = row ? decrypt(row.setting_value_enc) : def.defaultValue;

    if (def.isSecret && !includeSecrets) {
      result[`${key}_configured`] = Boolean(decrypted && decrypted.length > 0);
      continue;
    }
    result[key] = parseSettingValue(decrypted, def.type);
  }
  return result;
}

export function updateSettings(updates, adminUserId = null) {
  const db = getDb();
  const now = nowIso();
  const stmt = db.prepare(`
    INSERT INTO system_settings (setting_key, setting_value_enc, is_secret, updated_by, updated_at)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(setting_key) DO UPDATE SET
      setting_value_enc = excluded.setting_value_enc,
      is_secret = excluded.is_secret,
      updated_by = excluded.updated_by,
      updated_at = excluded.updated_at
  `);

  for (const [key, value] of Object.entries(updates)) {
    const def = SETTING_DEFINITIONS[key];
    if (!def) continue;
    if (def.isSecret && (value === undefined || value === null || value === '')) {
      continue;
    }
    const serialized = serializeSettingValue(value, def.type);
    stmt.run(key, encrypt(serialized), def.isSecret ? 1 : 0, adminUserId, now);
  }

  if (updates.clear_smtp_pass === true) {
    stmt.run('smtp_pass', encrypt(''), 1, adminUserId, now);
  }
  if (updates.clear_ai_api_key === true) {
    stmt.run('ai_api_key', encrypt(''), 1, adminUserId, now);
  }

  return getAllSettings({ includeSecrets: false });
}

export function getSmtpConfig() {
  const all = getAllSettings({ includeSecrets: true });
  return {
    host: all.smtp_host,
    port: Number(all.smtp_port) || 587,
    secure: Boolean(all.smtp_secure),
    user: all.smtp_user,
    pass: all.smtp_pass,
    fromName: all.smtp_from_name || 'LifeFlow',
  };
}

export function getAiConfig() {
  const all = getAllSettings({ includeSecrets: true });
  return {
    enabled: Boolean(all.ai_planner_enabled),
    provider: all.ai_provider || 'builtin',
    baseUrl: all.ai_base_url || '',
    model: all.ai_model || 'gpt-4o-mini',
    apiKey: all.ai_api_key || '',
  };
}
