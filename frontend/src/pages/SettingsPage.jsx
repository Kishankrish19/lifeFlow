import React, { useEffect, useState } from 'react';
import { Award, Bot, Copy, Key, Plus, Trash2 } from 'lucide-react';
import { apiRequest } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useTheme } from '../context/ThemeContext.jsx';

const MCP_MODULES = ['tasks', 'events', 'habits', 'goals', 'notes', 'journal'];

export function SettingsPage() {
  const { user, setUser, logout } = useAuth();
  const { theme, setTheme } = useTheme();
  const [name, setName] = useState(user?.name || '');
  const [timezone, setTimezone] = useState(user?.timezone || 'UTC');
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl || '');
  const [gamificationEnabled, setGamificationEnabled] = useState(Boolean(user?.gamificationEnabled));
  const [prefs, setPrefs] = useState(user?.notificationPrefs || {});

  const [passwords, setPasswords] = useState({ currentPassword: '', newPassword: '' });
  const [categories, setCategories] = useState([]);
  const [newCat, setNewCat] = useState({ name: '', color: '#6366f1' });
  const [gamification, setGamification] = useState(null);

  const [mcpTokens, setMcpTokens] = useState([]);
  const [mcpAudit, setMcpAudit] = useState([]);
  const [newTokenForm, setNewTokenForm] = useState({
    name: '',
    canWrite: false,
    allowedModules: [...MCP_MODULES],
  });
  const [revealedToken, setRevealedToken] = useState('');

  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  async function loadExtras() {
    try {
      const [cats, gam, tokens, audit] = await Promise.all([
        apiRequest('/categories'),
        apiRequest('/gamification'),
        apiRequest('/mcp-tokens'),
        apiRequest('/mcp-tokens/audit'),
      ]);
      setCategories(cats);
      setGamification(gam);
      setMcpTokens(tokens);
      setMcpAudit(audit);
    } catch (e) {
      setErr(e.message);
    }
  }

  useEffect(() => {
    loadExtras();
  }, []);

  async function saveProfile(e) {
    e.preventDefault();
    setMsg('');
    setErr('');
    try {
      const updated = await apiRequest('/auth/me', {
        method: 'PUT',
        body: {
          name,
          timezone,
          avatarUrl,
          theme,
          gamificationEnabled,
          notificationPrefs: prefs,
        },
      });
      setUser(updated);
      setTheme(updated.theme);
      setMsg('Profile & preferences saved.');
    } catch (e) {
      setErr(e.message);
    }
  }

  async function changePassword(e) {
    e.preventDefault();
    setMsg('');
    setErr('');
    try {
      await apiRequest('/auth/me/password', { method: 'PUT', body: passwords });
      setPasswords({ currentPassword: '', newPassword: '' });
      setMsg('Password updated successfully.');
    } catch (e) {
      setErr(e.message);
    }
  }

  async function addCategory(e) {
    e.preventDefault();
    if (!newCat.name.trim()) return;
    await apiRequest('/categories', { method: 'POST', body: newCat });
    setNewCat({ name: '', color: '#6366f1' });
    loadExtras();
  }

  async function deleteCategory(id) {
    await apiRequest(`/categories/${id}`, { method: 'DELETE' });
    loadExtras();
  }

  async function createMcpToken(e) {
    e.preventDefault();
    setRevealedToken('');
    try {
      const created = await apiRequest('/mcp-tokens', { method: 'POST', body: newTokenForm });
      setRevealedToken(created.rawToken);
      setNewTokenForm({ name: '', canWrite: false, allowedModules: [...MCP_MODULES] });
      loadExtras();
    } catch (e) {
      setErr(e.message);
    }
  }

  async function toggleMcpWrite(token) {
    await apiRequest(`/mcp-tokens/${token.mcpTokenId}`, {
      method: 'PATCH',
      body: { canWrite: !token.canWrite },
    });
    loadExtras();
  }

  async function revokeMcpToken(id) {
    await apiRequest(`/mcp-tokens/${id}`, { method: 'DELETE' });
    loadExtras();
  }

  async function handleLogoutAll() {
    await apiRequest('/auth/logout-all', { method: 'POST' });
    await logout();
  }

  return (
    <div className="grid" style={{ gap: 20 }}>
      <div>
        <h1 style={{ margin: 0, fontSize: '1.5rem' }}>Settings & Integrations</h1>
        <div className="muted" style={{ fontSize: '0.9rem' }}>
          Manage your profile, reminders, categories, achievements, and MCP AI tokens
        </div>
      </div>

      {msg && <div className="alert alert-success">{msg}</div>}
      {err && <div className="alert alert-error">{err}</div>}

      <div className="grid grid-2">
        {/* Profile & Notification Preferences */}
        <form className="card grid" onSubmit={saveProfile}>
          <h3 style={{ margin: 0 }}>Profile & Preferences</h3>
          <div className="field">
            <label>Name</label>
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} required />
          </div>
          <div className="grid grid-2">
            <div className="field">
              <label>Theme</label>
              <select className="select" value={theme} onChange={(e) => setTheme(e.target.value)}>
                <option value="dark">Dark (Blue/Purple)</option>
                <option value="light">Light</option>
              </select>
            </div>
            <div className="field">
              <label>Timezone</label>
              <input className="input" value={timezone} onChange={(e) => setTimezone(e.target.value)} />
            </div>
          </div>
          <div className="field">
            <label>Avatar URL (optional)</label>
            <input className="input" value={avatarUrl} onChange={(e) => setAvatarUrl(e.target.value)} />
          </div>

          <label className="row" style={{ cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={prefs.inAppReminders !== false}
              onChange={(e) => setPrefs({ ...prefs, inAppReminders: e.target.checked })}
            />
            <span>Enable in-app reminders</span>
          </label>
          <label className="row" style={{ cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={Boolean(prefs.emailReminders)}
              onChange={(e) => setPrefs({ ...prefs, emailReminders: e.target.checked })}
            />
            <span>Send email reminders (requires Admin SMTP)</span>
          </label>
          <label className="row" style={{ cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={gamificationEnabled}
              onChange={(e) => setGamificationEnabled(e.target.checked)}
            />
            <span>Enable optional gamification points & badges</span>
          </label>

          <button type="submit" className="btn btn-primary">Save Preferences</button>
        </form>

        {/* Security & Categories */}
        <div className="grid" style={{ gap: 16 }}>
          <form className="card grid" onSubmit={changePassword}>
            <h3 style={{ margin: 0 }}>Security & Sessions</h3>
            <div className="field">
              <label>Current Password</label>
              <input
                type="password"
                className="input"
                value={passwords.currentPassword}
                onChange={(e) => setPasswords({ ...passwords, currentPassword: e.target.value })}
                required
              />
            </div>
            <div className="field">
              <label>New Password (min 8 chars)</label>
              <input
                type="password"
                className="input"
                value={passwords.newPassword}
                onChange={(e) => setPasswords({ ...passwords, newPassword: e.target.value })}
                minLength={8}
                required
              />
            </div>
            <div className="row-between">
              <button type="submit" className="btn btn-primary btn-sm">Update Password</button>
              <button type="button" className="btn btn-danger btn-sm" onClick={handleLogoutAll}>
                Revoke All Devices
              </button>
            </div>
          </form>

          <div className="card">
            <h3 style={{ marginTop: 0 }}>Task Categories</h3>
            <form className="row" onSubmit={addCategory} style={{ marginBottom: 12 }}>
              <input
                className="input"
                placeholder="New category..."
                value={newCat.name}
                onChange={(e) => setNewCat({ ...newCat, name: e.target.value })}
              />
              <input
                type="color"
                value={newCat.color}
                onChange={(e) => setNewCat({ ...newCat, color: e.target.value })}
                style={{ width: 42, height: 36, border: 'none', background: 'none' }}
              />
              <button type="submit" className="btn btn-sm"><Plus size={14} /></button>
            </form>
            <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
              {categories.map((c) => (
                <span key={c.categoryId} className="badge" style={{ borderLeft: `4px solid ${c.color}` }}>
                  {c.name}
                  <button
                    onClick={() => deleteCategory(c.categoryId)}
                    style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--danger)' }}
                    aria-label="Delete category"
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Gamification */}
      {gamification?.enabled && (
        <div className="card">
          <div className="row-between" style={{ marginBottom: 12 }}>
            <div className="row">
              <Award size={18} color="var(--warning)" />
              <h3 style={{ margin: 0 }}>Achievements</h3>
            </div>
            <span className="badge">{gamification.points} Total Points</span>
          </div>
          <div className="grid grid-3">
            {gamification.achievements.map((a) => (
              <div key={a.key} className="card-subtle" style={{ opacity: a.unlocked ? 1 : 0.55 }}>
                <div className="row-between">
                  <strong>{a.name}</strong>
                  <span className={`badge ${a.unlocked ? 'badge-success' : ''}`}>
                    {a.unlocked ? 'Unlocked' : `${a.points} pts`}
                  </span>
                </div>
                <div className="muted" style={{ fontSize: '0.82rem', marginTop: 4 }}>{a.description}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* MCP Tokens & Audit Log */}
      <div className="card grid" style={{ gap: 16 }}>
        <div className="row">
          <Bot size={20} color="var(--accent)" />
          <div>
            <h3 style={{ margin: 0 }}>MCP Server Tokens (AI Assistant Access)</h3>
            <div className="muted" style={{ fontSize: '0.84rem' }}>
              Connect AI clients via HTTP (<code>/api/v1/mcp</code>) or stdio (<code>LIFEFLOW_MCP_TOKEN</code>).
              Write access also requires Admin permission.
            </div>
          </div>
        </div>

        {revealedToken && (
          <div className="alert alert-success row-between">
            <span style={{ wordBreak: 'break-all' }}>
              <strong>Copy your MCP token now (shown once):</strong> <code>{revealedToken}</code>
            </span>
            <button
              className="btn btn-sm"
              onClick={() => navigator.clipboard?.writeText(revealedToken)}
            >
              <Copy size={14} /> Copy
            </button>
          </div>
        )}

        <form className="grid grid-3" onSubmit={createMcpToken} style={{ alignItems: 'end' }}>
          <div className="field">
            <label>Token Label</label>
            <input
              className="input"
              placeholder="e.g. Claude Desktop / LifeFlow AI"
              value={newTokenForm.name}
              onChange={(e) => setNewTokenForm({ ...newTokenForm, name: e.target.value })}
              required
            />
          </div>
          <label className="row" style={{ cursor: 'pointer', paddingBottom: 8 }}>
            <input
              type="checkbox"
              checked={newTokenForm.canWrite}
              onChange={(e) => setNewTokenForm({ ...newTokenForm, canWrite: e.target.checked })}
            />
            <span>Permit AI to alter/update my data</span>
          </label>
          <button type="submit" className="btn btn-primary">
            <Key size={15} /> Generate MCP Token
          </button>
        </form>

        {mcpTokens.length > 0 && (
          <div className="grid" style={{ gap: 8 }}>
            {mcpTokens.map((t) => (
              <div key={t.mcpTokenId} className="card-subtle row-between" style={{ flexWrap: 'wrap' }}>
                <div>
                  <strong>{t.name}</strong>{' '}
                  <code className="muted" style={{ fontSize: '0.8rem' }}>{t.tokenPrefix}...</code>
                  <div className="muted" style={{ fontSize: '0.78rem' }}>
                    Permissions: {t.canWrite ? 'Read + Write' : 'Read-Only'}
                    {t.lastUsedAt ? ` • Last used ${new Date(t.lastUsedAt).toLocaleString()}` : ''}
                  </div>
                </div>
                <div className="row">
                  <button className="btn btn-sm" onClick={() => toggleMcpWrite(t)}>
                    {t.canWrite ? 'Switch to Read-Only' : 'Allow Write'}
                  </button>
                  <button className="btn btn-sm btn-danger" onClick={() => revokeMcpToken(t.mcpTokenId)}>
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {mcpAudit.length > 0 && (
          <div>
            <h4 style={{ margin: '8px 0' }}>Recent AI Activity Log</h4>
            <div className="grid" style={{ gap: 6 }}>
              {mcpAudit.slice(0, 10).map((l) => (
                <div key={l.logId} className="card-subtle row-between" style={{ padding: '8px 12px', fontSize: '0.84rem' }}>
                  <div>
                    <strong>{l.toolName}</strong> ({l.actionType}/{l.moduleName}) — {l.summary}
                  </div>
                  <span className={`badge ${l.status === 'success' ? 'badge-success' : 'badge-high'}`}>
                    {l.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
