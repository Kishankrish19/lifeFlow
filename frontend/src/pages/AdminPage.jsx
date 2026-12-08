import React, { useEffect, useState } from 'react';
import { Mail, Save, Send, ShieldCheck } from 'lucide-react';
import { apiRequest } from '../api/client.js';

const ALL_MODULES = ['tasks', 'events', 'habits', 'goals', 'notes', 'journal'];

export function AdminPage() {
  const [settings, setSettings] = useState(null);
  const [smtpPassInput, setSmtpPassInput] = useState('');
  const [testRecipient, setTestRecipient] = useState('');
  const [users, setUsers] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function loadAdmin() {
    try {
      const [s, u, logs] = await Promise.all([
        apiRequest('/admin/settings'),
        apiRequest('/admin/users'),
        apiRequest('/admin/mcp-audit'),
      ]);
      setSettings(s);
      setUsers(u);
      setAuditLogs(logs);
      if (!testRecipient && s.smtp_user) {
        setTestRecipient(s.smtp_user);
      }
    } catch (e) {
      setErr(e.message);
    }
  }

  useEffect(() => {
    loadAdmin();
  }, []);

  async function handleSaveSettings(e) {
    e.preventDefault();
    setMsg('');
    setErr('');
    setBusy(true);
    try {
      const payload = {
        ...settings,
        ...(smtpPassInput ? { smtp_pass: smtpPassInput } : {}),
      };
      const updated = await apiRequest('/admin/settings', { method: 'PUT', body: payload });
      setSettings(updated);
      setSmtpPassInput('');
      setMsg('Admin configuration saved and encrypted in SQLite!');
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleSendTestEmail() {
    setMsg('');
    setErr('');
    try {
      await apiRequest('/admin/settings/test-email', {
        method: 'POST',
        body: { to: testRecipient },
      });
      setMsg(`Test email sent to ${testRecipient}!`);
    } catch (e) {
      setErr(e.message);
    }
  }

  function toggleWritableModule(mod) {
    const current = Array.isArray(settings.mcp_writable_modules) ? settings.mcp_writable_modules : [];
    const next = current.includes(mod) ? current.filter((m) => m !== mod) : [...current, mod];
    setSettings({ ...settings, mcp_writable_modules: next });
  }

  async function toggleUserActive(u) {
    try {
      await apiRequest(`/admin/users/${u.userId}`, {
        method: 'PATCH',
        body: { isActive: !u.isActive },
      });
      loadAdmin();
    } catch (e) {
      setErr(e.message);
    }
  }

  async function toggleUserRole(u) {
    try {
      await apiRequest(`/admin/users/${u.userId}`, {
        method: 'PATCH',
        body: { role: u.role === 'admin' ? 'user' : 'admin' },
      });
      loadAdmin();
    } catch (e) {
      setErr(e.message);
    }
  }

  if (!settings) {
    return err ? <div className="alert alert-error">{err}</div> : <div className="muted">Loading admin configuration...</div>;
  }

  return (
    <div className="grid" style={{ gap: 20 }}>
      <div className="row">
        <ShieldCheck size={24} color="var(--accent)" />
        <div>
          <h1 style={{ margin: 0, fontSize: '1.5rem' }}>Admin System Configuration</h1>
          <div className="muted" style={{ fontSize: '0.9rem' }}>
            Configure SMTP sender & app password, JWT/security TTLs, MCP AI permissions, and users
          </div>
        </div>
      </div>

      {msg && <div className="alert alert-success">{msg}</div>}
      {err && <div className="alert alert-error">{err}</div>}

      <form className="grid" style={{ gap: 20 }} onSubmit={handleSaveSettings}>
        {/* SMTP Configuration */}
        <div className="card grid" style={{ gap: 14 }}>
          <div className="row-between">
            <div className="row">
              <Mail size={18} color="var(--accent)" />
              <h3 style={{ margin: 0 }}>SMTP Email Configuration</h3>
            </div>
            <span className={`badge ${settings.smtp_pass_configured ? 'badge-success' : ''}`}>
              {settings.smtp_pass_configured ? 'App Password Stored (Encrypted)' : 'No App Password Set'}
            </span>
          </div>

          <div className="grid grid-2">
            <div className="field">
              <label>Sender Email Address</label>
              <input
                type="email"
                className="input"
                placeholder="your-email@gmail.com"
                value={settings.smtp_user || ''}
                onChange={(e) => setSettings({ ...settings, smtp_user: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Sender Display Name</label>
              <input
                className="input"
                value={settings.smtp_from_name || 'LifeFlow'}
                onChange={(e) => setSettings({ ...settings, smtp_from_name: e.target.value })}
              />
            </div>
          </div>

          <div className="grid grid-3">
            <div className="field">
              <label>SMTP Host</label>
              <input
                className="input"
                value={settings.smtp_host || 'smtp.gmail.com'}
                onChange={(e) => setSettings({ ...settings, smtp_host: e.target.value })}
              />
            </div>
            <div className="field">
              <label>SMTP Port</label>
              <input
                type="number"
                className="input"
                value={settings.smtp_port || 587}
                onChange={(e) => setSettings({ ...settings, smtp_port: Number(e.target.value) })}
              />
            </div>
            <div className="field">
              <label>SMTP App Password (leave blank to keep current)</label>
              <input
                type="password"
                className="input"
                placeholder="Enter 16-char app password"
                value={smtpPassInput}
                onChange={(e) => setSmtpPassInput(e.target.value)}
              />
            </div>
          </div>

          <div className="row-between" style={{ flexWrap: 'wrap' }}>
            <label className="row" style={{ cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={Boolean(settings.smtp_secure)}
                onChange={(e) => setSettings({ ...settings, smtp_secure: e.target.checked })}
              />
              <span>Use implicit SSL/TLS (typically port 465; keep unchecked for STARTTLS port 587)</span>
            </label>

            <div className="row">
              <input
                type="email"
                className="input"
                style={{ width: 220 }}
                placeholder="Test recipient email"
                value={testRecipient}
                onChange={(e) => setTestRecipient(e.target.value)}
              />
              <button type="button" className="btn btn-sm" onClick={handleSendTestEmail}>
                <Send size={14} /> Test Email
              </button>
            </div>
          </div>
        </div>

        {/* MCP & AI Permissions */}
        <div className="card grid" style={{ gap: 12 }}>
          <h3 style={{ margin: 0 }}>MCP Server & AI Permissions</h3>
          <label className="row" style={{ cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={Boolean(settings.mcp_enabled)}
              onChange={(e) => setSettings({ ...settings, mcp_enabled: e.target.checked })}
            />
            <span>Enable MCP Server for AI fetching & analysis</span>
          </label>
          <label className="row" style={{ cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={Boolean(settings.mcp_allow_writes)}
              onChange={(e) => setSettings({ ...settings, mcp_allow_writes: e.target.checked })}
            />
            <span>Allow AI to alter/update user data via MCP (when token also permits)</span>
          </label>
          <label className="row" style={{ cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={Boolean(settings.mcp_allow_deletes)}
              onChange={(e) => setSettings({ ...settings, mcp_allow_deletes: e.target.checked })}
            />
            <span>Allow AI to delete records via MCP (keep unchecked for safety)</span>
          </label>

          <div className="field">
            <label>Modules AI is permitted to update</label>
            <div className="row" style={{ flexWrap: 'wrap' }}>
              {ALL_MODULES.map((mod) => {
                const active = (settings.mcp_writable_modules || []).includes(mod);
                return (
                  <button
                    type="button"
                    key={mod}
                    className={`btn btn-sm ${active ? 'btn-primary' : ''}`}
                    onClick={() => toggleWritableModule(mod)}
                  >
                    {mod}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Security & App Defaults */}
        <div className="card grid" style={{ gap: 14 }}>
          <h3 style={{ margin: 0 }}>Security, Tokens & Feature Defaults</h3>
          <div className="grid grid-4">
            <div className="field">
              <label>JWT Access TTL</label>
              <input
                className="input"
                value={settings.jwt_access_ttl || '15m'}
                onChange={(e) => setSettings({ ...settings, jwt_access_ttl: e.target.value })}
              />
            </div>
            <div className="field">
              <label>JWT Refresh TTL</label>
              <input
                className="input"
                value={settings.jwt_refresh_ttl || '7d'}
                onChange={(e) => setSettings({ ...settings, jwt_refresh_ttl: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Default Focus (min)</label>
              <input
                type="number"
                className="input"
                value={settings.default_focus_minutes || 25}
                onChange={(e) => setSettings({ ...settings, default_focus_minutes: Number(e.target.value) })}
              />
            </div>
            <div className="field">
              <label>Default Break (min)</label>
              <input
                type="number"
                className="input"
                value={settings.default_break_minutes || 5}
                onChange={(e) => setSettings({ ...settings, default_break_minutes: Number(e.target.value) })}
              />
            </div>
          </div>

          <div className="row" style={{ flexWrap: 'wrap', gap: 20 }}>
            <label className="row" style={{ cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={Boolean(settings.allow_registration)}
                onChange={(e) => setSettings({ ...settings, allow_registration: e.target.checked })}
              />
              <span>Allow new user registration</span>
            </label>
            <label className="row" style={{ cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={Boolean(settings.gamification_enabled)}
                onChange={(e) => setSettings({ ...settings, gamification_enabled: e.target.checked })}
              />
              <span>Enable gamification globally</span>
            </label>
          </div>

          <div>
            <button type="submit" className="btn btn-primary" disabled={busy}>
              <Save size={16} /> {busy ? 'Saving...' : 'Save All Admin Settings'}
            </button>
          </div>
        </div>
      </form>

      {/* User Management */}
      <div className="card">
        <h3 style={{ marginTop: 0 }}>Registered Users</h3>
        <div className="grid" style={{ gap: 8 }}>
          {users.map((u) => (
            <div key={u.userId} className="card-subtle row-between" style={{ flexWrap: 'wrap' }}>
              <div>
                <strong>{u.name}</strong> <span className="muted">({u.emailMasked})</span>
                <div className="muted" style={{ fontSize: '0.78rem' }}>
                  Role: {u.role} • Status: {u.isActive ? 'Active' : 'Disabled'}
                </div>
              </div>
              <div className="row">
                <button className="btn btn-sm" onClick={() => toggleUserRole(u)}>
                  Make {u.role === 'admin' ? 'User' : 'Admin'}
                </button>
                <button className="btn btn-sm" onClick={() => toggleUserActive(u)}>
                  {u.isActive ? 'Disable' : 'Activate'}
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Global MCP Audit Log */}
      {auditLogs.length > 0 && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>System MCP Audit Log</h3>
          <div className="grid" style={{ gap: 6 }}>
            {auditLogs.slice(0, 15).map((l) => (
              <div key={l.logId} className="card-subtle row-between" style={{ fontSize: '0.84rem' }}>
                <span>
                  User #{l.userId} • <strong>{l.toolName}</strong> ({l.actionType}/{l.moduleName}): {l.summary}
                </span>
                <span className={`badge ${l.status === 'success' ? 'badge-success' : 'badge-high'}`}>
                  {l.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
