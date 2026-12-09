import React, { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  BookOpen,
  Bot,
  Calendar,
  CheckSquare,
  Command,
  Flame,
  LayoutDashboard,
  Lock,
  LogOut,
  Megaphone,
  Menu,
  Moon,
  Plus,
  Settings,
  ShieldCheck,
  StickyNote,
  Sun,
  Target,
  Timer,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useTheme } from '../context/ThemeContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { apiRequest } from '../api/client.js';
import { Modal } from './Modal.jsx';
import { CommandPalette } from './CommandPalette.jsx';

const NAV_GROUPS = [
  {
    label: 'Overview',
    items: [
      { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { to: '/analytics', label: 'Analytics', icon: BarChart3 },
    ],
  },
  {
    label: 'Productivity',
    items: [
      { to: '/tasks', label: 'My Tasks', icon: CheckSquare },
      { to: '/calendar', label: 'Calendar', icon: Calendar },
      { to: '/habits', label: 'Habits', icon: Flame },
      { to: '/goals', label: 'Goals', icon: Target },
      { to: '/focus', label: 'Focus Timer', icon: Timer },
    ],
  },
  {
    label: 'Reflection & AI',
    items: [
      { to: '/notes', label: 'Notes', icon: StickyNote },
      { to: '/journal', label: 'Journal', icon: BookOpen },
      { to: '/ai', label: 'AI Planner', icon: Bot },
    ],
  },
  {
    label: 'Workspace',
    items: [
      { to: '/notifications', label: 'Notifications', icon: Bell },
      { to: '/settings', label: 'Settings', icon: Settings },
    ],
  },
];

export function Layout() {
  const { user, publicConfig, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const toast = useToast();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [quickOpen, setQuickOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [quickTitle, setQuickTitle] = useState('');
  const [quickPriority, setQuickPriority] = useState('Medium');
  const [quickDueDate, setQuickDueDate] = useState('');

  async function refreshNotificationsBadge() {
    try {
      const data = await apiRequest('/notifications');
      setUnreadCount(data.unreadCount || 0);
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    refreshNotificationsBadge();
  }, []);

  useEffect(() => {
    function onKeyDown(e) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((v) => !v);
      } else if (e.key === 'Escape') {
        setCmdOpen(false);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  async function handleQuickAdd(e) {
    e.preventDefault();
    if (!quickTitle.trim()) return;
    await apiRequest('/tasks', {
      method: 'POST',
      body: {
        title: quickTitle.trim(),
        priority: quickPriority,
        dueDate: quickDueDate || null,
      },
    });
    toast.success(`Added task "${quickTitle.trim()}"`);
    setQuickTitle('');
    setQuickDueDate('');
    setQuickOpen(false);
    navigate('/tasks');
  }

  const initials = (user?.name || 'U')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="app-shell">
      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`}>
        <div className="row-between" style={{ paddingRight: 4 }}>
          <div className="brand">
            <div className="brand-badge">LF</div>
            <div>
              <div>LifeFlow</div>
              <div className="muted" style={{ fontSize: '0.68rem', fontWeight: 500 }}>
                Encrypted Organizer
              </div>
            </div>
          </div>
          <button
            className="btn btn-sm mobile-menu-btn"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close navigation"
          >
            <X size={16} />
          </button>
        </div>

        <nav className="nav-list">
          {NAV_GROUPS.map((group) => (
            <div key={group.label}>
              <div className="nav-section-label">{group.label}</div>
              {group.items
                .filter((item) => item.to !== '/ai' || publicConfig.aiPlannerEnabled !== false)
                .map(({ to, label, icon: Icon }) => (
                  <NavLink
                    key={to}
                    to={to}
                    className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
                    onClick={() => setSidebarOpen(false)}
                  >
                    <Icon size={17} />
                    <span style={{ flex: 1 }}>{label}</span>
                    {to === '/notifications' && unreadCount > 0 && (
                      <span className="badge">{unreadCount}</span>
                    )}
                  </NavLink>
                ))}
            </div>
          ))}

          {user?.role === 'admin' && (
            <div>
              <div className="nav-section-label">Administration</div>
              <NavLink
                to="/admin"
                className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
                onClick={() => setSidebarOpen(false)}
              >
                <ShieldCheck size={17} />
                <span>Admin Control</span>
              </NavLink>
            </div>
          )}
        </nav>

        <div className="card-subtle" style={{ marginTop: 10, padding: 11 }}>
          <div className="row" style={{ marginBottom: 8 }}>
            <div
              style={{
                width: 34,
                height: 34,
                borderRadius: '50%',
                background: 'linear-gradient(135deg, var(--accent), var(--accent-2))',
                color: '#fff',
                display: 'grid',
                placeItems: 'center',
                fontWeight: 700,
                fontSize: '0.82rem',
                flexShrink: 0,
              }}
            >
              {initials}
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: '0.86rem', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {user?.name}
              </div>
              <div className="muted" style={{ fontSize: '0.74rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {user?.role === 'admin' ? 'Administrator' : 'Personal Workspace'}
              </div>
            </div>
          </div>
          <button
            className="btn btn-sm"
            style={{ width: '100%' }}
            onClick={async () => {
              await logout();
              navigate('/login');
            }}
          >
            <LogOut size={14} />
            Sign Out
          </button>
        </div>
      </aside>

      <div className="main-column">
        {publicConfig.systemBanner && (
          <div className="system-banner">
            <Megaphone size={15} color="var(--accent)" />
            <span>{publicConfig.systemBanner}</span>
          </div>
        )}

        <header className="topbar">
          <div className="row">
            <button
              className="btn btn-sm mobile-menu-btn"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation"
            >
              <Menu size={18} />
            </button>
            <button
              className="btn btn-sm"
              onClick={() => setCmdOpen(true)}
              style={{ color: 'var(--text-secondary)', minWidth: 190, justifyContent: 'space-between' }}
            >
              <span className="row" style={{ gap: 6 }}>
                <Command size={14} /> Search or jump...
              </span>
              <span className="badge" style={{ fontSize: '0.68rem' }}>Ctrl K</span>
            </button>
            <span className="badge badge-success" title="All personal fields encrypted with AES-256-GCM">
              <Lock size={11} /> AES-256-GCM
            </span>
          </div>

          <div className="row">
            <button className="btn btn-primary btn-sm" onClick={() => setQuickOpen(true)}>
              <Plus size={16} />
              Quick Task
            </button>
            <button
              className="btn btn-sm"
              onClick={() => navigate('/notifications')}
              aria-label="Notifications"
            >
              <Bell size={16} />
              {unreadCount > 0 && <span className="badge">{unreadCount}</span>}
            </button>
            <button className="btn btn-sm" onClick={toggleTheme} aria-label="Toggle theme">
              {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
            </button>
          </div>
        </header>

        <main className="page-content">
          <Outlet context={{ refreshNotificationsBadge }} />
        </main>
      </div>

      <Modal open={quickOpen} title="Quick Add Task" onClose={() => setQuickOpen(false)}>
        <form className="grid" onSubmit={handleQuickAdd}>
          <div className="field">
            <label>Task Title</label>
            <input
              className="input"
              value={quickTitle}
              onChange={(e) => setQuickTitle(e.target.value)}
              placeholder="e.g. Complete 5G NR training module"
              required
              autoFocus
            />
          </div>
          <div className="grid grid-2">
            <div className="field">
              <label>Priority</label>
              <select
                className="select"
                value={quickPriority}
                onChange={(e) => setQuickPriority(e.target.value)}
              >
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>
            </div>
            <div className="field">
              <label>Due Date</label>
              <input
                type="date"
                className="input"
                value={quickDueDate}
                onChange={(e) => setQuickDueDate(e.target.value)}
              />
            </div>
          </div>
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <button type="button" className="btn" onClick={() => setQuickOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              Create Task
            </button>
          </div>
        </form>
      </Modal>

      <CommandPalette
        open={cmdOpen}
        onClose={() => setCmdOpen(false)}
        onQuickTask={() => setQuickOpen(true)}
      />
    </div>
  );
}
