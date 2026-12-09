import React, { useEffect, useState } from 'react';
import {
  Activity,
  Bot,
  Database,
  Key,
  Lock,
  Mail,
  Save,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Users,
} from 'lucide-react';
import { apiRequest } from '../api/client.js';
import { useToast } from '../context/ToastContext.jsx';

const MCP_MODULES = [
  'tasks',
  'events',
  'habits',
  'goals',
  'notes',
  'journal',
  'categories',
  'notifications',
];

function Toggle({ value, onChange, label }) {
  return (
    <button
      type="button"
      className={`toggle-pill ${value ? 'on' : ''}`}
      onClick={() => onChange(!value)}
      aria-label={label}
    >
      <span className="toggle-knob" />
    </button>
  );
}

export function AdminPage() {
  const toast = useToast();
  const [tab, setTab] = useState('overview');
  const [overview, setOverview] = useState(null);
  const [settings, setSettings] = useState(null);
  const [users, setUsers] = useState([]);
  const [mcpTokens, setMcpTokens] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);

  const [smtpPassInput, setSmtpPassInput] = useState('');
  const [aiApiKeyInput, setAiApiKeyInput] = useState('');
  const [testRecipient, setTestRecipient] = useState('');
  const [auditFilter, setAuditFilter] = useState({ status: 'all', actionType: 'all', moduleName: 'all' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  async function loadAll() {
    try {
      const qs = new URLSearchParams(auditFilter);
      const [ov, s, u, tokens, logs] = await Promise.all([
        apiRequest('/admin/overview'),
        apiRequest('/admin/settings'),
        apiRequest('/admin/users'),
        apiRequest('/admin/mcp-tokens'),
        apiRequest(`/admin/mcp-audit?${qs.toString()}`),
      ]);
      setOverview(ov);
      setSettings(s);
      setUsers(u);
      setMcpTokens(tokens);
      setAuditLogs(logs);
      if (!testRecipient && s.smtp_user) {
        setTestRecipient(s.smtp_user);
      }
    } catch (e) {
      setErr(e.message);
    }
  }

  useEffect(() => {
    loadAll();
  }, [auditFilter.status, auditFilter.actionType, auditFilter.moduleName]);

  async function saveSettings(extraPayload = {}) {
    setErr('');
    setBusy(true);
    try {
      const payload = {
        ...settings,
        ...(smtpPassInput ? { smtp_pass: smtpPassInput } : {}),
        ...(aiApiKeyInput ? { ai_api_key: aiApiKeyInput } : {}),
        ...extraPayload,
      };
      const updated = await apiRequest('/admin/settings', { method: 'PUT', body: payload });
      setSettings(updated);
      setSmtpPassInput('');
      setAiApiKeyInput('');
      toast.success('Admin configuration encrypted & saved!');
      loadAll();
    } catch (e) {
      setErr(e.message);
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleSendTestEmail() {
    setErr('');
    try {
      await apiRequest('/admin/settings/test-email', {
        method: 'POST',
        body: { to: testRecipient },
      });
      toast.success(`Test email delivered to ${testRecipient}`);
    } catch (e) {
      setErr(e.message);
      toast.error(e.message);
    }
  }

  function toggleModuleList(key, mod) {
    const list = Array.isArray(settings[key]) ? settings[key] : [];
    const next = list.includes(mod) ? list.filter((m) => m !== mod) : [...list, mod];
    setSettings({ ...settings, [key]: next });
  }

  async function toggleUserActive(u) {
    try {
      await apiRequest(`/admin/users/${u.userId}`, { method: 'PATCH', body: { isActive: !u.isActive } });
      toast.success(`Updated status for ${u.name}`);
      loadAll();
    } catch (e) {
      toast.error(e.message);
    }
  }

  async function toggleUserRole(u) {
    try {
      await apiRequest(`/admin/users/${u.userId}`, {
        method: 'PATCH',
        body: { role: u.role === 'admin' ? 'user' : 'admin' },
      });
      toast.success(`Updated role for ${u.name}`);
      loadAll();
    } catch (e) {
      toast.error(e.message);
    }
  }

  async function revokeUserSessions(u) {
    const res = await apiRequest(`/admin/users/${u.userId}/revoke-sessions`, { method: 'POST' });
    toast.info(`Revoked ${res.revokedCount} active session(s) for ${u.name}`);
    loadAll();
  }

  async function revokeMcpToken(id) {
    await apiRequest(`/admin/mcp-tokens/${id}`, { method: 'DELETE' });
    toast.info('Revoked MCP token');
    loadAll();
  }

  if (!settings || !overview) {
    return err ? <div className="alert alert-error">{err}</div> : <div className="muted">Loading Luxury Admin Control Center...</div>;
  }

  return (
    <div className="grid" style={{ gap: 20 }}>
      {/* Executive Header */}
      <div className="hero-card row-between" style={{ flexWrap: 'wrap' }}>
        <div className="row">
          <div className="stat-icon">
            <ShieldCheck size={22} />
          </div>
          <div>
            <h1 style={{ margin: 0, fontSize: '1.55rem' }}>Admin Control Center</h1>
            <div className="muted" style={{ fontSize: '0.9rem' }}>
              Central governance for AI/MCP permissions, encrypted SMTP mail, JWT policies & workspaces
            </div>
          </div>
        </div>
        <div className="row" style={{ flexWrap: 'wrap' }}>
          <span className="badge badge-success"><Lock size={12} /> {overview.security.encryptionAlgorithm}</span>
          <button className="btn btn-primary" onClick={() => saveSettings()} disabled={busy}>
            <Save size={15} /> {busy ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </div>

      {/* Telemetry Strip */}
      <div className="grid grid-4">
        <div className="card row">
          <div className="stat-icon"><Users size={18} /></div>
          <div>
            <div className="muted" style={{ fontSize: '0.78rem' }}>Active Users</div>
            <div style={{ fontSize: '1.45rem', fontWeight: 700 }}>
              {overview.users.active} / {overview.users.total}
            </div>
            <div className="muted" style={{ fontSize: '0.75rem' }}>{overview.users.admins} admin(s)</div>
          </div>
        </div>
        <div className="card row">
          <div className="stat-icon"><Database size={18} /></div>
          <div>
            <div className="muted" style={{ fontSize: '0.78rem' }}>Encrypted Records</div>
            <div style={{ fontSize: '1.45rem', fontWeight: 700 }}>{overview.records.totalEncryptedRecords}</div>
            <div className="muted" style={{ fontSize: '0.75rem' }}>Stored in local SQLite</div>
          </div>
        </div>
        <div className="card row">
          <div className="stat-icon"><Bot size={18} /></div>
          <div>
            <div className="muted" style={{ fontSize: '0.78rem' }}>MCP / AI Activity</div>
            <div style={{ fontSize: '1.45rem', fontWeight: 700 }}>{overview.aiAndMcp.totalCalls}</div>
            <div className="muted" style={{ fontSize: '0.75rem' }}>
              {overview.aiAndMcp.activeMcpTokens} active token(s) • {overview.aiAndMcp.deniedCalls} denied
            </div>
          </div>
        </div>
        <div className="card row">
          <div className="stat-icon"><Mail size={18} /></div>
          <div>
            <div className="muted" style={{ fontSize: '0.78rem' }}>SMTP & Sessions</div>
            <div style={{ fontSize: '1.15rem', fontWeight: 700 }}>
              {overview.security.smtpConfigured ? 'SMTP Ready' : 'SMTP Pending'}
            </div>
            <div className="muted" style={{ fontSize: '0.75rem' }}>
              {overview.security.activeRefreshSessions} active refresh token(s)
            </div>
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="tabs">
        {[
          { id: 'overview', label: 'Overview', icon: Activity },
          { id: 'ai', label: 'AI & MCP Command', icon: Bot },
          { id: 'smtp', label: 'SMTP Email', icon: Mail },
          { id: 'security', label: 'Security & JWT', icon: Key },
          { id: 'users', label: 'Users & Sessions', icon: Users },
          { id: 'defaults', label: 'UX & Defaults', icon: Sliders },
        ].map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            className={`tab-btn ${tab === id ? 'active' : ''}`}
            onClick={() => setTab(id)}
          >
            <Icon size={15} /> {label}
          </button>
        ))}
      </div>

      {err && <div className="alert alert-error">{err}</div>}

      {/* TAB 1: OVERVIEW */}
      {tab === 'overview' && (
        <div className="grid grid-2">
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Encrypted Storage Breakdown</h3>
            <div className="grid grid-2" style={{ gap: 10 }}>
              {Object.entries(overview.records)
                .filter(([k]) => k !== 'totalEncryptedRecords')
                .map(([k, v]) => (
                  <div key={k} className="card-subtle row-between">
                    <span style={{ textTransform: 'capitalize' }}>{k}</span>
                    <span className="badge">{v}</span>
                  </div>
                ))}
            </div>
          </div>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Live Policy Snapshot</h3>
            <div className="grid" style={{ gap: 10 }}>
              {[
                { label: 'MCP Server Enabled', ok: overview.aiAndMcp.mcpEnabled },
                { label: 'AI Write/Update Access', ok: overview.aiAndMcp.mcpAllowWrites },
                { label: 'AI Bulk Operations', ok: overview.aiAndMcp.mcpAllowBulk },
                { label: 'AI Destructive Deletes', ok: overview.aiAndMcp.mcpAllowDeletes },
                { label: 'In-App AI Planner', ok: overview.aiAndMcp.aiPlannerEnabled },
                { label: 'SMTP Email Delivery Configured', ok: overview.security.smtpConfigured },
              ].map((row) => (
                <div key={row.label} className="card-subtle row-between">
                  <span>{row.label}</span>
                  <span className={`badge ${row.ok ? 'badge-success' : ''}`}>
                    {row.ok ? 'Enabled' : 'Disabled'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: AI & MCP COMMAND CENTER */}
      {tab === 'ai' && (
        <div className="grid" style={{ gap: 18 }}>
          <div className="grid grid-2">
            <div className="card grid" style={{ gap: 12 }}>
              <h3 style={{ margin: 0 }}>AI & MCP Master Switches</h3>
              {[
                { key: 'mcp_enabled', title: 'Enable MCP Server', desc: 'Allows authenticated AI clients to read & analyze workspace data.' },
                { key: 'ai_planner_enabled', title: 'Enable In-App AI Planner', desc: 'Shows the AI Goal Breakdown, Daily Scheduler & Weekly Review UI.' },
                { key: 'mcp_allow_writes', title: 'Permit AI Data Modifications', desc: 'Allows AI to create & update records using the UI service layer.' },
                { key: 'mcp_allow_bulk', title: 'Permit AI Bulk Operations', desc: 'Allows batch task updates and one-click AI plan/schedule application.' },
                { key: 'mcp_allow_deletes', title: 'Permit AI Destructive Deletes', desc: 'Allows delete_task / delete_note / delete_goal via MCP (use cautiously).' },
              ].map((item) => (
                <div key={item.key} className="card-subtle row-between">
                  <div>
                    <div style={{ fontWeight: 600, fontSize: '0.92rem' }}>{item.title}</div>
                    <div className="muted" style={{ fontSize: '0.78rem' }}>{item.desc}</div>
                  </div>
                  <Toggle
                    value={Boolean(settings[item.key])}
                    onChange={(v) => setSettings({ ...settings, [item.key]: v })}
                    label={item.title}
                  />
                </div>
              ))}
            </div>

            <div className="card grid" style={{ gap: 12, alignContent: 'start' }}>
              <h3 style={{ margin: 0 }}>External LLM & Guardrails</h3>
              <div className="grid grid-2">
                <div className="field">
                  <label>AI Planner Engine</label>
                  <select
                    className="select"
                    value={settings.ai_provider || 'builtin'}
                    onChange={(e) => setSettings({ ...settings, ai_provider: e.target.value })}
                  >
                    <option value="builtin">Built-in Offline Intelligence</option>
                    <option value="openai_compatible">OpenAI-Compatible API</option>
                    <option value="gemini">Google Gemini API</option>
                  </select>
                </div>
                <div className="field">
                  <label>MCP Rate Limit (calls / min)</label>
                  <input
                    type="number"
                    className="input"
                    min={5}
                    max={600}
                    value={settings.mcp_rate_limit_per_min || 60}
                    onChange={(e) => setSettings({ ...settings, mcp_rate_limit_per_min: Number(e.target.value) })}
                  />
                </div>
              </div>

              {settings.ai_provider && settings.ai_provider !== 'builtin' && (
                <>
                  <div className="grid grid-2">
                    <div className="field">
                      <label>Model Name</label>
                      <input
                        className="input"
                        value={settings.ai_model || ''}
                        onChange={(e) => setSettings({ ...settings, ai_model: e.target.value })}
                        placeholder="gpt-4o-mini or gemini-2.0-flash"
                      />
                    </div>
                    {settings.ai_provider === 'openai_compatible' && (
                      <div className="field">
                        <label>Base URL</label>
                        <input
                          className="input"
                          value={settings.ai_base_url || ''}
                          onChange={(e) => setSettings({ ...settings, ai_base_url: e.target.value })}
                          placeholder="https://api.openai.com/v1"
                        />
                      </div>
                    )}
                  </div>
                  <div className="field">
                    <label>
                      Provider API Key ({settings.ai_api_key_configured ? 'Encrypted key stored' : 'Not configured'})
                    </label>
                    <div className="row">
                      <input
                        type="password"
                        className="input"
                        placeholder="Enter API key to store encrypted"
                        value={aiApiKeyInput}
                        onChange={(e) => setAiApiKeyInput(e.target.value)}
                      />
                      {settings.ai_api_key_configured && (
                        <button
                          type="button"
                          className="btn btn-sm btn-danger"
                          onClick={() => saveSettings({ clear_ai_api_key: true })}
                        >
                          Clear
                        </button>
                      )}
                    </div>
                  </div>
                </>
              )}

              <button type="button" className="btn btn-primary" onClick={() => saveSettings()} disabled={busy}>
                <Save size={15} /> Save AI & MCP Controls
              </button>
            </div>
          </div>

          {/* Granular Module Permission Matrix */}
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Granular Module Permission Matrix</h3>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Module</th>
                  <th>AI Read / Analyze</th>
                  <th>AI Create / Update</th>
                </tr>
              </thead>
              <tbody>
                {MCP_MODULES.map((mod) => {
                  const canRead = (settings.mcp_readable_modules || []).includes(mod);
                  const canWrite = (settings.mcp_writable_modules || []).includes(mod);
                  return (
                    <tr key={mod}>
                      <td style={{ textTransform: 'capitalize', fontWeight: 600 }}>{mod}</td>
                      <td>
                        <Toggle
                          value={canRead}
                          onChange={() => toggleModuleList('mcp_readable_modules', mod)}
                          label={`Toggle read for ${mod}`}
                        />
                      </td>
                      <td>
                        <Toggle
                          value={canWrite}
                          onChange={() => toggleModuleList('mcp_writable_modules', mod)}
                          label={`Toggle write for ${mod}`}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* System MCP Tokens & Audit Inspector */}
          <div className="grid grid-2">
            <div className="card">
              <h3 style={{ marginTop: 0 }}>All Issued MCP Tokens</h3>
              {mcpTokens.length === 0 ? (
                <div className="muted">No MCP tokens issued yet.</div>
              ) : (
                <div className="grid" style={{ gap: 8 }}>
                  {mcpTokens.map((t) => (
                    <div key={t.mcpTokenId} className="card-subtle row-between">
                      <div>
                        <strong>{t.name}</strong> <span className="muted">({t.userName})</span>
                        <div className="muted" style={{ fontSize: '0.78rem' }}>
                          <code>{t.tokenPrefix}...</code> • {t.canWrite ? 'Read/Write' : 'Read-Only'} • {t.isActive ? 'Active' : 'Revoked'}
                        </div>
                      </div>
                      {t.isActive && (
                        <button className="btn btn-sm btn-danger" onClick={() => revokeMcpToken(t.mcpTokenId)}>
                          Revoke
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="card">
              <div className="row-between" style={{ marginBottom: 12, flexWrap: 'wrap' }}>
                <h3 style={{ margin: 0 }}>MCP Audit Inspector</h3>
                <div className="row">
                  <select
                    className="select"
                    style={{ width: 115 }}
                    value={auditFilter.status}
                    onChange={(e) => setAuditFilter({ ...auditFilter, status: e.target.value })}
                  >
                    <option value="all">All Status</option>
                    <option value="success">Success</option>
                    <option value="denied">Denied</option>
                    <option value="error">Error</option>
                  </select>
                  <select
                    className="select"
                    style={{ width: 110 }}
                    value={auditFilter.actionType}
                    onChange={(e) => setAuditFilter({ ...auditFilter, actionType: e.target.value })}
                  >
                    <option value="all">All Ops</option>
                    <option value="read">Read</option>
                    <option value="write">Write</option>
                  </select>
                </div>
              </div>
              {auditLogs.length === 0 ? (
                <div className="muted">No matching MCP audit logs.</div>
              ) : (
                <div className="grid" style={{ gap: 6, maxHeight: 320, overflowY: 'auto' }}>
                  {auditLogs.map((l) => (
                    <div key={l.logId} className="card-subtle row-between" style={{ fontSize: '0.82rem' }}>
                      <div>
                        <strong>{l.toolName}</strong> ({l.actionType}/{l.moduleName}) — {l.summary}
                      </div>
                      <span className={`badge ${l.status === 'success' ? 'badge-success' : 'badge-high'}`}>
                        {l.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: SMTP EMAIL */}
      {tab === 'smtp' && (
        <div className="card grid" style={{ gap: 14 }}>
          <div className="row-between">
            <div>
              <h3 style={{ margin: 0 }}>SMTP Sender & App Password</h3>
              <div className="muted" style={{ fontSize: '0.84rem' }}>
                Stored encrypted with AES-256-GCM; used for password reset emails and reminder alerts
              </div>
            </div>
            <span className={`badge ${settings.smtp_pass_configured ? 'badge-success' : ''}`}>
              {settings.smtp_pass_configured ? 'App Password Configured' : 'App Password Not Set'}
            </span>
          </div>

          <div className="grid grid-2">
            <div className="field">
              <label>Sender Email Address</label>
              <input
                type="email"
                className="input"
                placeholder="sender@gmail.com"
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
              <label>SMTP App Password (leave blank to keep)</label>
              <div className="row">
                <input
                  type="password"
                  className="input"
                  placeholder="Enter 16-char app password"
                  value={smtpPassInput}
                  onChange={(e) => setSmtpPassInput(e.target.value)}
                />
                {settings.smtp_pass_configured && (
                  <button
                    type="button"
                    className="btn btn-sm btn-danger"
                    onClick={() => saveSettings({ clear_smtp_pass: true })}
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="row-between" style={{ flexWrap: 'wrap' }}>
            <label className="row" style={{ cursor: 'pointer' }}>
              <Toggle
                value={Boolean(settings.smtp_secure)}
                onChange={(v) => setSettings({ ...settings, smtp_secure: v })}
                label="Implicit TLS"
              />
              <span>Implicit SSL/TLS (port 465; leave off for STARTTLS port 587)</span>
            </label>
            <button type="button" className="btn btn-primary" onClick={() => saveSettings()} disabled={busy}>
              <Save size={15} /> Save SMTP Settings
            </button>
          </div>

          <div className="card-subtle row-between" style={{ flexWrap: 'wrap' }}>
            <div>
              <strong>Verify Delivery</strong>
              <div className="muted" style={{ fontSize: '0.82rem' }}>
                Save your SMTP settings first, then send a live test email.
              </div>
            </div>
            <div className="row">
              <input
                type="email"
                className="input"
                style={{ width: 240 }}
                placeholder="recipient@example.com"
                value={testRecipient}
                onChange={(e) => setTestRecipient(e.target.value)}
              />
              <button type="button" className="btn" onClick={handleSendTestEmail}>
                <Send size={14} /> Send Test Email
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: SECURITY & JWT */}
      {tab === 'security' && (
        <div className="card grid" style={{ gap: 14 }}>
          <h3 style={{ margin: 0 }}>JWT Token Lifetimes & Access Control</h3>
          <div className="grid grid-4">
            <div className="field">
              <label>Access Token TTL</label>
              <input
                className="input"
                value={settings.jwt_access_ttl || '15m'}
                onChange={(e) => setSettings({ ...settings, jwt_access_ttl: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Refresh Token TTL</label>
              <input
                className="input"
                value={settings.jwt_refresh_ttl || '7d'}
                onChange={(e) => setSettings({ ...settings, jwt_refresh_ttl: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Reset Link Expiry (min)</label>
              <input
                type="number"
                className="input"
                value={settings.password_reset_ttl_minutes || 30}
                onChange={(e) => setSettings({ ...settings, password_reset_ttl_minutes: Number(e.target.value) })}
              />
            </div>
            <div className="field">
              <label>Min Password Length</label>
              <input
                type="number"
                className="input"
                min={6}
                max={64}
                value={settings.min_password_length || 8}
                onChange={(e) => setSettings({ ...settings, min_password_length: Number(e.target.value) })}
              />
            </div>
          </div>

          <div className="card-subtle row-between">
            <div>
              <strong>Allow Public User Registration</strong>
              <div className="muted" style={{ fontSize: '0.8rem' }}>
                Disable to lock down workspace to existing accounts only.
              </div>
            </div>
            <Toggle
              value={Boolean(settings.allow_registration)}
              onChange={(v) => setSettings({ ...settings, allow_registration: v })}
              label="Allow Registration"
            />
          </div>

          <div className="card-subtle row-between">
            <div>
              <strong style={{ color: 'var(--warning)' }}>Maintenance Mode Notice</strong>
              <div className="muted" style={{ fontSize: '0.8rem' }}>
                Flags maintenance status in public config.
              </div>
            </div>
            <Toggle
              value={Boolean(settings.maintenance_mode)}
              onChange={(v) => setSettings({ ...settings, maintenance_mode: v })}
              label="Maintenance Mode"
            />
          </div>

          <button type="button" className="btn btn-primary" style={{ justifySelf: 'start' }} onClick={() => saveSettings()}>
            <Save size={15} /> Save Security Policies
          </button>
        </div>
      )}

      {/* TAB 5: USERS & SESSIONS */}
      {tab === 'users' && (
        <div className="card" style={{ overflowX: 'auto' }}>
          <div className="row-between" style={{ marginBottom: 12 }}>
            <h3 style={{ margin: 0 }}>Workspace Directory</h3>
            <span className="muted" style={{ fontSize: '0.82rem' }}>
              <ShieldAlert size={14} style={{ verticalAlign: 'middle' }} /> Encrypted user data remains private even to admins
            </span>
          </div>
          <table className="data-table">
            <thead>
              <tr>
                <th>User</th>
                <th>Role</th>
                <th>Status</th>
                <th>Tasks</th>
                <th>Active Sessions</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.userId}>
                  <td>
                    <div style={{ fontWeight: 600 }}>{u.name}</div>
                    <div className="muted" style={{ fontSize: '0.78rem' }}>{u.emailMasked}</div>
                  </td>
                  <td><span className="badge">{u.role}</span></td>
                  <td>
                    <span className={`badge ${u.isActive ? 'badge-success' : 'badge-high'}`}>
                      {u.isActive ? 'Active' : 'Suspended'}
                    </span>
                  </td>
                  <td>{u.tasksCount}</td>
                  <td>{u.activeSessions}</td>
                  <td>
                    <div className="row" style={{ flexWrap: 'wrap' }}>
                      <button className="btn btn-sm" onClick={() => toggleUserRole(u)}>
                        {u.role === 'admin' ? 'Demote' : 'Make Admin'}
                      </button>
                      <button className="btn btn-sm" onClick={() => toggleUserActive(u)}>
                        {u.isActive ? 'Suspend' : 'Activate'}
                      </button>
                      <button className="btn btn-sm btn-danger" onClick={() => revokeUserSessions(u)}>
                        Revoke Sessions
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 6: UX & DEFAULTS */}
      {tab === 'defaults' && (
        <div className="card grid" style={{ gap: 14 }}>
          <h3 style={{ margin: 0 }}>Application Defaults & System Banner</h3>
          <div className="grid grid-3">
            <div className="field">
              <label>Default Theme for New Users</label>
              <select
                className="select"
                value={settings.default_theme || 'dark'}
                onChange={(e) => setSettings({ ...settings, default_theme: e.target.value })}
              >
                <option value="dark">Dark (Midnight Blue/Purple)</option>
                <option value="light">Light</option>
              </select>
            </div>
            <div className="field">
              <label>Default Focus Timer (min)</label>
              <input
                type="number"
                className="input"
                value={settings.default_focus_minutes || 25}
                onChange={(e) => setSettings({ ...settings, default_focus_minutes: Number(e.target.value) })}
              />
            </div>
            <div className="field">
              <label>Default Break Timer (min)</label>
              <input
                type="number"
                className="input"
                value={settings.default_break_minutes || 5}
                onChange={(e) => setSettings({ ...settings, default_break_minutes: Number(e.target.value) })}
              />
            </div>
          </div>

          <div className="field">
            <label>System-Wide Announcement Banner (leave blank to hide)</label>
            <input
              className="input"
              placeholder="e.g. Scheduled backup tonight at 11:00 PM"
              value={settings.system_banner || ''}
              onChange={(e) => setSettings({ ...settings, system_banner: e.target.value })}
            />
          </div>

          <div className="card-subtle row-between">
            <div>
              <strong>Global Gamification</strong>
              <div className="muted" style={{ fontSize: '0.8rem' }}>
                Enable points & achievement badges across workspaces.
              </div>
            </div>
            <Toggle
              value={Boolean(settings.gamification_enabled)}
              onChange={(v) => setSettings({ ...settings, gamification_enabled: v })}
              label="Gamification"
            />
          </div>

          <button type="button" className="btn btn-primary" style={{ justifySelf: 'start' }} onClick={() => saveSettings()}>
            <Save size={15} /> Save UX Defaults
          </button>
        </div>
      )}
    </div>
  );
}
