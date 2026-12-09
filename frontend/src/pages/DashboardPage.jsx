import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Bot,
  CheckCircle2,
  Clock,
  Flame,
  Play,
  Plus,
  Sparkles,
  Target,
  Timer,
  TrendingUp,
} from 'lucide-react';
import { Bar } from 'react-chartjs-2';
import {
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Legend,
  LinearScale,
  Tooltip,
} from 'chart.js';
import { apiRequest } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip, Legend);

export function DashboardPage() {
  const { user, publicConfig } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  async function loadDashboard() {
    try {
      const res = await apiRequest('/dashboard');
      setData(res);
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    loadDashboard();
  }, []);

  async function handleToggleTask(taskId) {
    await apiRequest(`/tasks/${taskId}/toggle`, { method: 'PATCH' });
    toast.success('Task status updated');
    loadDashboard();
  }

  async function handleLogHabit(habitId) {
    await apiRequest(`/habits/${habitId}/logs`, { method: 'POST', body: {} });
    toast.success('Habit check-in updated');
    loadDashboard();
  }

  if (error) return <div className="alert alert-error">{error}</div>;
  if (!data) return <div className="muted">Loading your workspace...</div>;

  const { stats, upcomingEvents, activeGoals, habits, recommendedTasks, weeklyTrend, gamification } = data;
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const todayCompletionPct = stats.tasksToday ? Math.round((stats.completedToday / stats.tasksToday) * 100) : 0;

  const chartData = {
    labels: weeklyTrend.map((d) => d.date.slice(5)),
    datasets: [
      {
        label: 'Tasks Completed',
        data: weeklyTrend.map((d) => d.tasksCompleted),
        backgroundColor: 'rgba(99, 102, 241, 0.8)',
        borderRadius: 6,
      },
      {
        label: 'Focus (15m blocks)',
        data: weeklyTrend.map((d) => Math.round(d.focusMinutes / 15)),
        backgroundColor: 'rgba(139, 92, 246, 0.55)',
        borderRadius: 6,
      },
    ],
  };

  return (
    <div className="grid" style={{ gap: 20 }}>
      {/* Hero Banner */}
      <div className="hero-card row-between" style={{ flexWrap: 'wrap' }}>
        <div style={{ flex: '1 1 320px' }}>
          <div className="muted" style={{ fontSize: '0.84rem', marginBottom: 4 }}>
            {new Date().toLocaleDateString(undefined, {
              weekday: 'long',
              month: 'long',
              day: 'numeric',
              year: 'numeric',
            })}
          </div>
          <h1 style={{ margin: '0 0 8px', fontSize: '1.6rem' }}>
            {greeting}, {user?.name}
          </h1>
          <div className="row" style={{ maxWidth: 420 }}>
            <div className="progress-track" style={{ flex: 1 }}>
              <div className="progress-fill" style={{ width: `${todayCompletionPct}%` }} />
            </div>
            <span style={{ fontSize: '0.82rem', fontWeight: 600 }}>
              {todayCompletionPct}% today
            </span>
          </div>
        </div>
        <div className="row" style={{ flexWrap: 'wrap' }}>
          {gamification?.enabled && (
            <span className="badge" style={{ padding: '6px 12px' }}>
              <Sparkles size={14} /> {gamification.points} pts
            </span>
          )}
          {publicConfig.aiPlannerEnabled !== false && (
            <Link to="/ai" className="btn btn-sm">
              <Bot size={15} /> AI Planner
            </Link>
          )}
          <Link to="/tasks" className="btn btn-primary btn-sm">
            <Plus size={15} /> Manage Tasks
          </Link>
          <Link to="/focus" className="btn btn-sm">
            <Play size={15} /> Focus Timer
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-4">
        <div className="card row">
          <div className="stat-icon"><CheckCircle2 size={19} /></div>
          <div>
            <div className="muted" style={{ fontSize: '0.8rem' }}>Tasks Today</div>
            <div style={{ fontSize: '1.55rem', fontWeight: 700 }}>
              {stats.completedToday} / {stats.tasksToday}
            </div>
            <div className="muted" style={{ fontSize: '0.76rem' }}>
              {stats.pendingCount} pending • {stats.overdueCount} overdue
            </div>
          </div>
        </div>
        <div className="card row">
          <div className="stat-icon" style={{ color: 'var(--warning)', background: 'var(--warning-soft)' }}>
            <Flame size={19} />
          </div>
          <div>
            <div className="muted" style={{ fontSize: '0.8rem' }}>Habits Today</div>
            <div style={{ fontSize: '1.55rem', fontWeight: 700 }}>
              {stats.habitsCompletedToday} / {stats.activeHabitsCount}
            </div>
            <div className="muted" style={{ fontSize: '0.76rem' }}>Daily consistency</div>
          </div>
        </div>
        <div className="card row">
          <div className="stat-icon"><Target size={19} /></div>
          <div>
            <div className="muted" style={{ fontSize: '0.8rem' }}>Active Goals</div>
            <div style={{ fontSize: '1.55rem', fontWeight: 700 }}>{stats.activeGoalsCount}</div>
            <div className="muted" style={{ fontSize: '0.76rem' }}>{stats.completedGoalsCount} completed</div>
          </div>
        </div>
        <div className="card row">
          <div className="stat-icon" style={{ color: 'var(--info)', background: 'rgba(56, 189, 248, 0.14)' }}>
            <Timer size={19} />
          </div>
          <div>
            <div className="muted" style={{ fontSize: '0.8rem' }}>Weekly Focus</div>
            <div style={{ fontSize: '1.55rem', fontWeight: 700 }}>{stats.weeklyFocusHours}h</div>
            <div className="muted" style={{ fontSize: '0.76rem' }}>{stats.weeklyTasksCompleted} tasks (7d)</div>
          </div>
        </div>
      </div>

      <div className="grid grid-2">
        {/* Smart Recommended Next Tasks */}
        <div className="card">
          <div className="row-between" style={{ marginBottom: 14 }}>
            <div className="row">
              <TrendingUp size={18} color="var(--accent)" />
              <h3 style={{ margin: 0, fontSize: '1.05rem' }}>Smart Priority Queue</h3>
            </div>
            <Link to="/tasks" className="muted" style={{ fontSize: '0.84rem' }}>View all</Link>
          </div>
          {recommendedTasks.length === 0 ? (
            <div className="muted">All caught up! Add a task or use the AI Planner.</div>
          ) : (
            <div className="grid" style={{ gap: 10 }}>
              {recommendedTasks.map((t) => (
                <div key={t.taskId} className="card-subtle row-between">
                  <div className="row" style={{ minWidth: 0 }}>
                    <button
                      className="btn btn-sm"
                      onClick={() => handleToggleTask(t.taskId)}
                      title="Mark completed"
                    >
                      <CheckCircle2 size={15} />
                    </button>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 600, fontSize: '0.92rem' }}>{t.title}</div>
                      <div className="muted" style={{ fontSize: '0.78rem' }}>
                        {t.dueDate ? `Due ${t.dueDate}` : 'No due date'} • {t.estimatedMinutes}m
                        {t.goalName ? ` • ${t.goalName}` : ''}
                      </div>
                    </div>
                  </div>
                  <div className="row">
                    <span className={`badge badge-${t.priority.toLowerCase()}`}>{t.priority}</span>
                    <button
                      className="btn btn-sm"
                      onClick={() => navigate(`/focus?taskId=${t.taskId}`)}
                      title="Start Focus Session"
                    >
                      <Play size={13} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Weekly Chart */}
        <div className="card">
          <div className="row-between" style={{ marginBottom: 14 }}>
            <h3 style={{ margin: 0, fontSize: '1.05rem' }}>7-Day Productivity Trend</h3>
            <Link to="/analytics" className="muted" style={{ fontSize: '0.84rem' }}>Full report</Link>
          </div>
          <div style={{ height: 225 }}>
            <Bar
              data={chartData}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { labels: { color: '#94a3b8' } } },
                scales: {
                  x: { ticks: { color: '#94a3b8' }, grid: { display: false } },
                  y: { beginAtZero: true, ticks: { color: '#94a3b8', precision: 0 } },
                },
              }}
            />
          </div>
        </div>
      </div>

      <div className="grid grid-3">
        <div className="card">
          <div className="row-between" style={{ marginBottom: 12 }}>
            <div className="row">
              <Flame size={18} color="var(--warning)" />
              <h3 style={{ margin: 0, fontSize: '1.02rem' }}>Daily Habits</h3>
            </div>
            <Link to="/habits" className="muted" style={{ fontSize: '0.82rem' }}>All habits</Link>
          </div>
          {habits.length === 0 ? (
            <div className="muted">No active habits yet.</div>
          ) : (
            <div className="grid" style={{ gap: 8 }}>
              {habits.map((h) => (
                <div key={h.habitId} className="card-subtle row-between">
                  <div>
                    <div style={{ fontWeight: 500, fontSize: '0.9rem' }}>{h.habitName}</div>
                    <div className="muted" style={{ fontSize: '0.76rem' }}>Streak: {h.currentStreak}d</div>
                  </div>
                  <button
                    className={`btn btn-sm ${h.completedToday ? 'btn-primary' : ''}`}
                    onClick={() => handleLogHabit(h.habitId)}
                  >
                    {h.completedToday ? 'Done' : 'Check In'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card">
          <div className="row-between" style={{ marginBottom: 12 }}>
            <div className="row">
              <Target size={18} color="var(--accent)" />
              <h3 style={{ margin: 0, fontSize: '1.02rem' }}>Active Goals</h3>
            </div>
            <Link to="/goals" className="muted" style={{ fontSize: '0.82rem' }}>All goals</Link>
          </div>
          {activeGoals.length === 0 ? (
            <div className="muted">No active goals yet.</div>
          ) : (
            <div className="grid" style={{ gap: 10 }}>
              {activeGoals.map((g) => (
                <div key={g.goalId} className="card-subtle">
                  <div className="row-between" style={{ marginBottom: 6 }}>
                    <strong style={{ fontSize: '0.9rem' }}>{g.goalName}</strong>
                    <span className="badge">{g.progress}%</span>
                  </div>
                  <div className="progress-track">
                    <div className="progress-fill" style={{ width: `${g.progress}%` }} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card">
          <div className="row-between" style={{ marginBottom: 12 }}>
            <div className="row">
              <Clock size={18} color="var(--info)" />
              <h3 style={{ margin: 0, fontSize: '1.02rem' }}>Upcoming Events</h3>
            </div>
            <Link to="/calendar" className="muted" style={{ fontSize: '0.82rem' }}>Calendar</Link>
          </div>
          {upcomingEvents.length === 0 ? (
            <div className="muted">No upcoming events scheduled.</div>
          ) : (
            <div className="grid" style={{ gap: 8 }}>
              {upcomingEvents.map((ev) => (
                <div key={ev.eventId} className="card-subtle">
                  <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>{ev.title}</div>
                  <div className="muted" style={{ fontSize: '0.78rem' }}>
                    {new Date(ev.startTime).toLocaleString([], {
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
