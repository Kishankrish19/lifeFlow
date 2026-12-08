import React, { useEffect, useState } from 'react';
import { Flame, Plus, Trash2 } from 'lucide-react';
import { apiRequest } from '../api/client.js';
import { Modal } from '../components/Modal.jsx';
import { ConfirmDialog } from '../components/ConfirmDialog.jsx';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function buildLastNDays(n = 35) {
  const days = [];
  const today = new Date();
  for (let i = n - 1; i >= 0; i -= 1) {
    const dt = new Date(today);
    dt.setDate(today.getDate() - i);
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, '0');
    const d = String(dt.getDate()).padStart(2, '0');
    days.push(`${y}-${m}-${d}`);
  }
  return days;
}

export function HabitsPage() {
  const [habits, setHabits] = useState([]);
  const [goals, setGoals] = useState([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [form, setForm] = useState({
    habitName: '',
    description: '',
    frequency: 'daily',
    selectedDays: ['Mon', 'Wed', 'Fri'],
    reminderTime: '',
    goalId: '',
  });
  const [error, setError] = useState('');
  const heatmapDays = buildLastNDays(35);

  async function loadHabits() {
    try {
      const [hList, gList] = await Promise.all([apiRequest('/habits'), apiRequest('/goals')]);
      setHabits(hList);
      setGoals(gList);
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    loadHabits();
  }, []);

  function toggleDay(day) {
    setForm((prev) => ({
      ...prev,
      selectedDays: prev.selectedDays.includes(day)
        ? prev.selectedDays.filter((d) => d !== day)
        : [...prev.selectedDays, day],
    }));
  }

  async function handleCreate(e) {
    e.preventDefault();
    setError('');
    try {
      await apiRequest('/habits', {
        method: 'POST',
        body: {
          ...form,
          goalId: form.goalId ? Number(form.goalId) : null,
        },
      });
      setModalOpen(false);
      setForm({
        habitName: '',
        description: '',
        frequency: 'daily',
        selectedDays: ['Mon', 'Wed', 'Fri'],
        reminderTime: '',
        goalId: '',
      });
      loadHabits();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleLog(habitId, date) {
    await apiRequest(`/habits/${habitId}/logs`, {
      method: 'POST',
      body: date ? { date, status: 'toggle' } : {},
    });
    loadHabits();
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    await apiRequest(`/habits/${deleteTarget.habitId}`, { method: 'DELETE' });
    setDeleteTarget(null);
    loadHabits();
  }

  return (
    <div className="grid" style={{ gap: 18 }}>
      <div className="row-between" style={{ flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '1.5rem' }}>Habit Tracker</h1>
          <div className="muted" style={{ fontSize: '0.9rem' }}>
            Track daily/weekly routines, streaks, and 35-day consistency heatmaps
          </div>
        </div>
        <button className="btn btn-primary" onClick={() => setModalOpen(true)}>
          <Plus size={16} /> New Habit
        </button>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {habits.length === 0 ? (
        <div className="card muted" style={{ textAlign: 'center', padding: 36 }}>
          No habits created yet. Build consistency by adding your first routine!
        </div>
      ) : (
        <div className="grid grid-2">
          {habits.map((h) => {
            const doneSet = new Set(h.completedDates);
            return (
              <div key={h.habitId} className="card">
                <div className="row-between" style={{ marginBottom: 10 }}>
                  <div>
                    <h3 style={{ margin: 0, fontSize: '1.08rem' }}>{h.habitName}</h3>
                    <div className="muted" style={{ fontSize: '0.82rem' }}>
                      {h.frequency === 'selected_days'
                        ? `Days: ${h.selectedDays.join(', ')}`
                        : `Frequency: ${h.frequency}`}
                      {h.reminderTime ? ` • Reminder ${h.reminderTime}` : ''}
                    </div>
                  </div>
                  <div className="row">
                    <button
                      className={`btn btn-sm ${h.completedToday ? 'btn-primary' : ''}`}
                      onClick={() => handleLog(h.habitId)}
                    >
                      {h.completedToday ? 'Completed Today' : 'Mark Done'}
                    </button>
                    <button
                      className="btn btn-sm btn-danger"
                      onClick={() => setDeleteTarget(h)}
                      aria-label="Delete habit"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>

                <div className="row" style={{ gap: 14, marginBottom: 12, flexWrap: 'wrap' }}>
                  <span className="badge">
                    <Flame size={13} /> Current: {h.currentStreak}d
                  </span>
                  <span className="badge">Best: {h.bestStreak}d</span>
                  <span className="badge badge-success">7d: {h.weeklyRate}%</span>
                  <span className="badge">30d: {h.monthlyRate}%</span>
                </div>

                <div style={{ fontSize: '0.78rem', marginBottom: 6 }} className="muted">
                  Last 35 Days Heatmap (click a square to toggle)
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 5 }}>
                  {heatmapDays.map((d) => {
                    const active = doneSet.has(d);
                    return (
                      <button
                        key={d}
                        title={d}
                        onClick={() => handleLog(h.habitId, d)}
                        style={{
                          height: 22,
                          borderRadius: 5,
                          border: '1px solid var(--border)',
                          cursor: 'pointer',
                          background: active ? 'var(--success)' : 'var(--bg-surface-2)',
                          opacity: active ? 0.9 : 0.7,
                        }}
                      />
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal open={modalOpen} title="Create Habit" onClose={() => setModalOpen(false)}>
        <form className="grid" onSubmit={handleCreate}>
          <div className="field">
            <label>Habit Name</label>
            <input
              className="input"
              value={form.habitName}
              onChange={(e) => setForm({ ...form, habitName: e.target.value })}
              placeholder="e.g. Exercise 30 mins"
              required
            />
          </div>
          <div className="field">
            <label>Description</label>
            <input
              className="input"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </div>
          <div className="grid grid-2">
            <div className="field">
              <label>Frequency</label>
              <select
                className="select"
                value={form.frequency}
                onChange={(e) => setForm({ ...form, frequency: e.target.value })}
              >
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="selected_days">Selected Days</option>
              </select>
            </div>
            <div className="field">
              <label>Reminder Time (optional)</label>
              <input
                type="time"
                className="input"
                value={form.reminderTime}
                onChange={(e) => setForm({ ...form, reminderTime: e.target.value })}
              />
            </div>
          </div>

          {form.frequency === 'selected_days' && (
            <div className="field">
              <label>Select Days</label>
              <div className="row" style={{ flexWrap: 'wrap' }}>
                {WEEKDAYS.map((day) => (
                  <button
                    type="button"
                    key={day}
                    className={`btn btn-sm ${form.selectedDays.includes(day) ? 'btn-primary' : ''}`}
                    onClick={() => toggleDay(day)}
                  >
                    {day}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="field">
            <label>Link to Goal (optional)</label>
            <select
              className="select"
              value={form.goalId}
              onChange={(e) => setForm({ ...form, goalId: e.target.value })}
            >
              <option value="">None</option>
              {goals.map((g) => (
                <option key={g.goalId} value={g.goalId}>{g.goalName}</option>
              ))}
            </select>
          </div>

          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <button type="button" className="btn" onClick={() => setModalOpen(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary">Create Habit</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Habit"
        message={`Delete "${deleteTarget?.habitName}" and its history?`}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
