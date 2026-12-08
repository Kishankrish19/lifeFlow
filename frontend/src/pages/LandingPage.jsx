import React from 'react';
import { Link } from 'react-router-dom';
import { BarChart3, Bot, CheckSquare, Flame, Lock, Moon, Sun, Target } from 'lucide-react';
import { useTheme } from '../context/ThemeContext.jsx';

export function LandingPage() {
  const { theme, toggleTheme } = useTheme();

  return (
    <div style={{ minHeight: '100vh', padding: '24px' }}>
      <header className="row-between" style={{ maxWidth: 1120, margin: '0 auto 48px' }}>
        <div className="row">
          <div className="brand-badge">LF</div>
          <strong style={{ fontSize: '1.2rem' }}>LifeFlow</strong>
        </div>
        <div className="row">
          <button className="btn btn-sm" onClick={toggleTheme} aria-label="Toggle theme">
            {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
          </button>
          <Link to="/login" className="btn btn-sm">
            Login
          </Link>
          <Link to="/register" className="btn btn-primary btn-sm">
            Get Started
          </Link>
        </div>
      </header>

      <section style={{ maxWidth: 960, margin: '0 auto 54px', textAlign: 'center' }}>
        <span className="badge" style={{ marginBottom: 14 }}>
          PLAN • ORGANIZE • EXECUTE • TRACK • IMPROVE
        </span>
        <h1 style={{ fontSize: 'clamp(2rem, 4.5vw, 3.2rem)', margin: '8px 0 16px', letterSpacing: '-0.03em' }}>
          Your Personal Life Organizer, Unified & Encrypted
        </h1>
        <p className="muted" style={{ fontSize: '1.08rem', maxWidth: 680, margin: '0 auto 28px' }}>
          Connect daily tasks, smart calendar scheduling, habit streaks, long-term goals, notes,
          journaling, Pomodoro focus sessions, and AI MCP insights in one private workspace.
        </p>
        <div className="row" style={{ justifyContent: 'center', flexWrap: 'wrap' }}>
          <Link to="/register" className="btn btn-primary">
            Create Your Workspace
          </Link>
          <Link to="/login" className="btn">
            Sign In
          </Link>
        </div>
      </section>

      <section className="grid grid-3" style={{ maxWidth: 1120, margin: '0 auto' }}>
        {[
          {
            icon: CheckSquare,
            title: 'Tasks & Smart Calendar',
            desc: 'Prioritize work, add subtasks & recurring schedules, and link tasks directly to calendar slots.',
          },
          {
            icon: Target,
            title: 'Goals & Habit Streaks',
            desc: 'Break big goals into milestones with auto-progress and build consistency via heatmaps.',
          },
          {
            icon: BarChart3,
            title: 'Focus & Productivity Analytics',
            desc: 'Run Pomodoro sessions, write daily reflections, and review visual weekly/monthly reports.',
          },
          {
            icon: Lock,
            title: 'AES-256-GCM Encrypted SQLite',
            desc: 'All personal tasks, notes, journals, and SMTP credentials are encrypted at rest locally.',
          },
          {
            icon: Bot,
            title: 'Permission-Gated MCP Server',
            desc: 'Connect AI assistants via MCP to analyze productivity or update data only when permitted.',
          },
          {
            icon: Flame,
            title: 'Web & Mobile Ready API',
            desc: 'JWT access & refresh token rotation plus OpenAPI 3.0 docs for Android & iOS apps.',
          },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <div key={item.title} className="card">
              <div className="badge" style={{ marginBottom: 12 }}>
                <Icon size={15} />
              </div>
              <h3 style={{ margin: '0 0 8px', fontSize: '1.05rem' }}>{item.title}</h3>
              <p className="muted" style={{ margin: 0, fontSize: '0.92rem' }}>
                {item.desc}
              </p>
            </div>
          );
        })}
      </section>
    </div>
  );
}
