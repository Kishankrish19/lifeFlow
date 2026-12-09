import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  BookOpen,
  Bot,
  Calendar,
  CheckSquare,
  Flame,
  LayoutDashboard,
  Moon,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  StickyNote,
  Target,
  Timer,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useTheme } from '../context/ThemeContext.jsx';

export function CommandPalette({ open, onClose, onQuickTask }) {
  const { user } = useAuth();
  const { toggleTheme } = useTheme();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (open) setQuery('');
  }, [open]);

  if (!open) return null;

  const actions = [
    { label: 'Go to Dashboard', icon: LayoutDashboard, run: () => navigate('/dashboard') },
    { label: 'Go to My Tasks', icon: CheckSquare, run: () => navigate('/tasks') },
    { label: 'Go to Smart Calendar', icon: Calendar, run: () => navigate('/calendar') },
    { label: 'Go to Habits', icon: Flame, run: () => navigate('/habits') },
    { label: 'Go to Goals & Milestones', icon: Target, run: () => navigate('/goals') },
    { label: 'Go to Notes', icon: StickyNote, run: () => navigate('/notes') },
    { label: 'Go to Daily Journal', icon: BookOpen, run: () => navigate('/journal') },
    { label: 'Go to Focus Timer', icon: Timer, run: () => navigate('/focus') },
    { label: 'Go to Analytics', icon: BarChart3, run: () => navigate('/analytics') },
    { label: 'Go to AI Planner', icon: Bot, run: () => navigate('/ai') },
    { label: 'Go to Notifications', icon: Bell, run: () => navigate('/notifications') },
    { label: 'Go to Settings & MCP Tokens', icon: Settings, run: () => navigate('/settings') },
    ...(user?.role === 'admin'
      ? [{ label: 'Go to Admin Control Center', icon: ShieldCheck, run: () => navigate('/admin') }]
      : []),
    { label: 'Action: Quick Create Task', icon: Plus, run: () => onQuickTask?.() },
    { label: 'Action: Toggle Dark / Light Theme', icon: Moon, run: () => toggleTheme() },
  ];

  const filtered = actions.filter((a) =>
    a.label.toLowerCase().includes(query.trim().toLowerCase())
  );

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card"
        style={{ maxWidth: 520, padding: 14 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="row" style={{ borderBottom: '1px solid var(--border)', paddingBottom: 10, marginBottom: 10 }}>
          <Search size={17} className="muted" />
          <input
            className="input"
            style={{ border: 'none', background: 'transparent', boxShadow: 'none', padding: 4 }}
            placeholder="Jump to page or action..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoFocus
          />
          <span className="badge">ESC</span>
        </div>

        <div className="grid" style={{ gap: 4, maxHeight: 340, overflowY: 'auto' }}>
          {filtered.length === 0 ? (
            <div className="muted" style={{ padding: 14, textAlign: 'center' }}>
              No matching commands
            </div>
          ) : (
            filtered.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.label}
                  className="nav-item"
                  style={{ border: 'none', background: 'transparent', textAlign: 'left', cursor: 'pointer', width: '100%' }}
                  onClick={() => {
                    item.run();
                    onClose();
                  }}
                >
                  <Icon size={16} />
                  <span>{item.label}</span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
