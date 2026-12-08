import React, { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  BookOpen,
  Calendar,
  CheckSquare,
  Flame,
  LayoutDashboard,
  LogOut,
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
import { apiRequest } from '../api/client.js';
import { Modal } from './Modal.jsx';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/tasks', label: 'My Tasks', icon: CheckSquare },
  { to: '/calendar', label: 'Calendar', icon: Calendar },
  { to: '/habits', label: 'Habits', icon: Flame },
  { to: '/goals', label: 'Goals', icon: Target },
  { to: '/notes', label: 'Notes', icon: StickyNote },
  { to: '/journal', label: 'Journal', icon: BookOpen },
  { to: '/focus', label: 'Focus Timer', icon: Timer },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/notifications', label: 'Notifications', icon: Bell },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export function Layout() {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [quickOpen, setQuickOpen] = useState(false);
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
    setQuickTitle('');
    setQuickDueDate('');
    setQuickOpen(false);
    navigate('/tasks');
  }

  return (
    <div className="app-shell">
      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`}>
        <div className="row-between" style={{ paddingRight: 4 }}>
          <div className="brand">
            <div className="brand-badge">LF</div>
            <span>LifeFlow</span>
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
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
              onClick={() => setSidebarOpen(false)}
            >
              <Icon size={18} />
              <span style={{ flex: 1 }}>{label}</span>
              {to === '/notifications' && unreadCount > 0 && (
                <span className="badge">{unreadCount}</span>
              )}
            </NavLink>
          ))}

          {user?.role === 'admin' && (
            <NavLink
              to="/admin"
              className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
              onClick={() => setSidebarOpen(false)}
            >
              <ShieldCheck size={18} />
              <span>Admin Config</span>
            </NavLink>
          )}
        </nav>

        <div style={{ borderTop: '1px solid var(--border)', paddingTop: 12, marginTop: 12 }}>
          <div style={{ fontSize: '0.85rem', fontWeight: 600 }}>{user?.name}</div>
          <div className="muted" style={{ fontSize: '0.76rem', marginBottom: 10 }}>
            {user?.email} • {user?.role}
          </div>
          <button
            className="btn btn-sm"
            style={{ width: '100%' }}
            onClick={async () => {
              await logout();
              navigate('/login');
            }}
          >
            <LogOut size={15} />
            Sign Out
          </button>
        </div>
      </aside>

      <div className="main-column">
        <header className="topbar">
          <div className="row">
            <button
              className="btn btn-sm mobile-menu-btn"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation"
            >
              <Menu size={18} />
            </button>
            <span className="muted" style={{ fontSize: '0.88rem' }}>
              Encrypted Personal Workspace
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
              placeholder="e.g. Review sprint deliverables"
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
    </div>
  );
}
