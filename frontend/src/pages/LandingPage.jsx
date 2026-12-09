import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  Bot,
  CheckSquare,
  Flame,
  Lock,
  Moon,
  ShieldCheck,
  Sun,
  Target,
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext.jsx';

export function LandingPage() {
  const { theme, toggleTheme } = useTheme();

  return (
    <div style={{ minHeight: '100vh', padding: '24px' }}>
      <header className="row-between" style={{ maxWidth: 1140, margin: '0 auto 54px' }}>
        <div className="row">
          <div className="brand-badge">LF</div>
          <div>
            <strong style={{ fontSize: '1.22rem' }}>LifeFlow</strong>
            <div className="muted" style={{ fontSize: '0.72rem' }}>Personal Life Organizer</div>
          </div>
        </div>
        <div className="row">
          <button className="btn btn-sm" onClick={toggleTheme} aria-label="Toggle theme">
            {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
          </button>
          <Link to="/login" className="btn btn-sm">Login</Link>
          <Link to="/register" className="btn btn-primary btn-sm">Get Started</Link>
        </div>
      </header>

      <section style={{ maxWidth: 980, margin: '0 auto 48px', textAlign: 'center' }}>
        <span className="badge" style={{ marginBottom: 16, padding: '5px 14px' }}>
          PLAN • ORGANIZE • EXECUTE • TRACK • IMPROVE
        </span>
        <h1
          style={{
            fontSize: 'clamp(2.1rem, 4.8vw, 3.45rem)',
            margin: '8px 0 18px',
            letterSpacing: '-0.03em',
            lineHeight: 1.12,
          }}
        >
          Your Entire Life System, Unified &amp; Encrypted
        </h1>
        <p className="muted" style={{ fontSize: '1.08rem', maxWidth: 700, margin: '0 auto 28px' }}>
          Organize daily tasks, Kanban boards, smart calendars, habit streaks, long-term goals,
          notes, daily journals, Pomodoro focus sessions, and AI MCP planning in one private
          SQLite-encrypted workspace.
        </p>
        <div className="row" style={{ justifyContent: 'center', flexWrap: 'wrap', gap: 12 }}>
          <Link to="/register" className="btn btn-primary">
            Launch Workspace <ArrowRight size={16} />
          </Link>
          <Link to="/login" className="btn">Sign In</Link>
        </div>
      </section>

      <section className="hero-card" style={{ maxWidth: 1140, margin: '0 auto 36px' }}>
        <div className="grid grid-4" style={{ textAlign: 'center' }}>
          <div>
            <div style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--accent)' }}>AES-256-GCM</div>
            <div className="muted" style={{ fontSize: '0.82rem' }}>Encrypted local SQLite storage</div>
          </div>
          <div>
            <div style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--accent-2)' }}>JWT Rotation</div>
            <div className="muted" style={{ fontSize: '0.82rem' }}>Web, Android &amp; iOS ready</div>
          </div>
          <div>
            <div style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--success)' }}>29+ MCP Tools</div>
            <div className="muted" style={{ fontSize: '0.82rem' }}>Admin-governed AI read &amp; write</div>
          </div>
          <div>
            <div style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--info)' }}>Admin Suite</div>
            <div className="muted" style={{ fontSize: '0.82rem' }}>SMTP, LLM &amp; RBAC controls</div>
          </div>
        </div>
      </section>

      <section className="grid grid-3" style={{ maxWidth: 1140, margin: '0 auto' }}>
        {[
          {
            icon: CheckSquare,
            title: 'Tasks, Kanban & Focus',
            desc: 'Switch between List and Kanban Board, track subtasks & recurrences, and launch Pomodoro sessions directly from any task.',
          },
          {
            icon: Target,
            title: 'Goals & Habit Heatmaps',
            desc: 'Break goals into auto-calculated milestones and sustain daily routines with 35-day visual heatmaps and streaks.',
          },
          {
            icon: BarChart3,
            title: 'Analytics & Daily Reflection',
            desc: 'Capture structured journals and tagged notes while monitoring weekly/monthly productivity trends in Chart.js.',
          },
          {
            icon: Lock,
            title: 'End-to-End Local Encryption',
            desc: 'All personal content and SMTP app passwords are encrypted with AES-256-GCM before touching SQLite.',
          },
          {
            icon: Bot,
            title: 'In-App AI & MCP Server',
            desc: 'Preview goal roadmaps and daily time-blocks, or connect external AI agents via stdio/HTTP MCP.',
          },
          {
            icon: ShieldCheck,
            title: 'Luxury Admin Control Center',
            desc: 'Configure encrypted SMTP credentials, module-level AI permissions, JWT policies, and user sessions.',
          },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <div key={item.title} className="card">
              <div className="stat-icon" style={{ marginBottom: 14 }}>
                <Icon size={18} />
              </div>
              <h3 style={{ margin: '0 0 8px', fontSize: '1.05rem' }}>{item.title}</h3>
              <p className="muted" style={{ margin: 0, fontSize: '0.9rem' }}>
                {item.desc}
              </p>
            </div>
          );
        })}
      </section>
    </div>
  );
}
