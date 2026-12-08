import React, { useEffect, useState } from 'react';
import { Bar, Doughnut, Line } from 'react-chartjs-2';
import {
  ArcElement,
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Legend,
  LineElement,
  LinearScale,
  PointElement,
  Tooltip,
} from 'chart.js';
import { apiRequest } from '../api/client.js';

ChartJS.register(CategoryScale, LinearScale, BarElement, LineElement, PointElement, ArcElement, Tooltip, Legend);

export function AnalyticsPage() {
  const [range, setRange] = useState('week');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    apiRequest(`/analytics?range=${range}`)
      .then(setData)
      .catch((err) => setError(err.message));
  }, [range]);

  if (error) return <div className="alert alert-error">{error}</div>;
  if (!data) return <div className="muted">Loading analytics...</div>;

  const { summary, dailySeries, categoryBreakdown, pendingByPriority, habitConsistencyDetails, metricExplanations } = data;

  return (
    <div className="grid" style={{ gap: 20 }}>
      <div className="row-between" style={{ flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '1.5rem' }}>Productivity Analytics & Reports</h1>
          <div className="muted" style={{ fontSize: '0.9rem' }}>
            {data.startDate} to {data.endDate}
          </div>
        </div>
        <div className="row">
          <button className={`btn btn-sm ${range === 'week' ? 'btn-primary' : ''}`} onClick={() => setRange('week')}>
            Weekly (7d)
          </button>
          <button className={`btn btn-sm ${range === 'month' ? 'btn-primary' : ''}`} onClick={() => setRange('month')}>
            Monthly (30d)
          </button>
        </div>
      </div>

      <div className="grid grid-4">
        <div className="card">
          <div className="muted" style={{ fontSize: '0.82rem' }}>Tasks Completed</div>
          <div style={{ fontSize: '1.65rem', fontWeight: 700 }}>{summary.tasksCompleted}</div>
          <div className="muted" style={{ fontSize: '0.78rem' }}>{summary.pendingTasks} pending ({summary.overdueTasks} overdue)</div>
        </div>
        <div className="card">
          <div className="muted" style={{ fontSize: '0.82rem' }}>Habit Consistency</div>
          <div style={{ fontSize: '1.65rem', fontWeight: 700 }}>{summary.habitConsistencyPercent}%</div>
          <div className="muted" style={{ fontSize: '0.78rem' }}>Average across active habits</div>
        </div>
        <div className="card">
          <div className="muted" style={{ fontSize: '0.82rem' }}>Goals Completed</div>
          <div style={{ fontSize: '1.65rem', fontWeight: 700 }}>{summary.goalsCompleted} / {summary.totalGoals}</div>
          <div className="muted" style={{ fontSize: '0.78rem' }}>Avg progress: {summary.averageGoalProgressPercent}%</div>
        </div>
        <div className="card">
          <div className="muted" style={{ fontSize: '0.82rem' }}>Focus Time</div>
          <div style={{ fontSize: '1.65rem', fontWeight: 700 }}>{summary.focusHours}h</div>
          <div className="muted" style={{ fontSize: '0.78rem' }}>{summary.focusSessionsCount} completed sessions</div>
        </div>
      </div>

      <div className="grid grid-2">
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Daily Completions & Habits</h3>
          <div style={{ height: 240 }}>
            <Line
              data={{
                labels: dailySeries.map((d) => d.date.slice(5)),
                datasets: [
                  {
                    label: 'Tasks Completed',
                    data: dailySeries.map((d) => d.tasksCompleted),
                    borderColor: '#6366f1',
                    backgroundColor: 'rgba(99, 102, 241, 0.2)',
                    tension: 0.3,
                  },
                  {
                    label: 'Habits Logged',
                    data: dailySeries.map((d) => d.habitCompletions),
                    borderColor: '#10b981',
                    backgroundColor: 'rgba(16, 185, 129, 0.2)',
                    tension: 0.3,
                  },
                ],
              }}
              options={{ responsive: true, maintainAspectRatio: false }}
            />
          </div>
        </div>

        <div className="card">
          <h3 style={{ marginTop: 0 }}>Pending Tasks by Priority</h3>
          <div style={{ height: 240 }}>
            <Doughnut
              data={{
                labels: ['High', 'Medium', 'Low'],
                datasets: [
                  {
                    data: [pendingByPriority.High, pendingByPriority.Medium, pendingByPriority.Low],
                    backgroundColor: ['#ef4444', '#f59e0b', '#10b981'],
                    borderWidth: 0,
                  },
                ],
              }}
              options={{ responsive: true, maintainAspectRatio: false }}
            />
          </div>
        </div>
      </div>

      <div className="grid grid-2">
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Category Analysis</h3>
          <div style={{ height: 220 }}>
            <Bar
              data={{
                labels: categoryBreakdown.map((c) => c.category),
                datasets: [
                  { label: 'Completed', data: categoryBreakdown.map((c) => c.completed), backgroundColor: '#6366f1' },
                  { label: 'Pending', data: categoryBreakdown.map((c) => c.pending), backgroundColor: '#64748b' },
                ],
              }}
              options={{ responsive: true, maintainAspectRatio: false }}
            />
          </div>
        </div>

        <div className="card">
          <h3 style={{ marginTop: 0 }}>Habit Consistency Breakdown</h3>
          {habitConsistencyDetails.length === 0 ? (
            <div className="muted">No active habits yet.</div>
          ) : (
            <div className="grid" style={{ gap: 10 }}>
              {habitConsistencyDetails.map((h) => (
                <div key={h.habitId} className="card-subtle">
                  <div className="row-between" style={{ marginBottom: 6 }}>
                    <strong>{h.habitName}</strong>
                    <span className="badge">{h.rate}% • Streak {h.currentStreak}d</span>
                  </div>
                  <div className="progress-track">
                    <div className="progress-fill" style={{ width: `${h.rate}%` }} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0 }}>How Metrics Are Calculated</h3>
        <ul className="muted" style={{ margin: 0, paddingLeft: 18, fontSize: '0.9rem' }}>
          {Object.entries(metricExplanations).map(([k, desc]) => (
            <li key={k} style={{ marginBottom: 6 }}>
              <strong style={{ color: 'var(--text-primary)' }}>{k}:</strong> {desc}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
