import React, { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { apiRequest } from '../api/client.js';
import { Modal } from '../components/Modal.jsx';
import { ConfirmDialog } from '../components/ConfirmDialog.jsx';

export function GoalsPage() {
  const [goals, setGoals] = useState([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [newMilestone, setNewMilestone] = useState({});
  const [form, setForm] = useState({
    goalName: '',
    description: '',
    horizon: 'short_term',
    targetDate: '',
    milestonesText: '',
  });
  const [error, setError] = useState('');

  async function loadGoals() {
    try {
      setGoals(await apiRequest('/goals'));
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    loadGoals();
  }, []);

  async function handleCreate(e) {
    e.preventDefault();
    setError('');
    const milestones = form.milestonesText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    try {
      await apiRequest('/goals', {
        method: 'POST',
        body: {
          goalName: form.goalName,
          description: form.description,
          horizon: form.horizon,
          targetDate: form.targetDate || null,
          milestones,
        },
      });
      setModalOpen(false);
      setForm({ goalName: '', description: '', horizon: 'short_term', targetDate: '', milestonesText: '' });
      loadGoals();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleToggleMilestone(milestoneId) {
    await apiRequest(`/milestones/${milestoneId}`, { method: 'PUT', body: { toggle: true } });
    loadGoals();
  }

  async function handleAddMilestone(goalId) {
    const title = (newMilestone[goalId] || '').trim();
    if (!title) return;
    await apiRequest(`/goals/${goalId}/milestones`, { method: 'POST', body: { title } });
    setNewMilestone((prev) => ({ ...prev, [goalId]: '' }));
    loadGoals();
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    await apiRequest(`/goals/${deleteTarget.goalId}`, { method: 'DELETE' });
    setDeleteTarget(null);
    loadGoals();
  }

  return (
    <div className="grid" style={{ gap: 18 }}>
      <div className="row-between" style={{ flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '1.5rem' }}>Goals & Milestones</h1>
          <div className="muted" style={{ fontSize: '0.9rem' }}>
            Break long-term ambitions into milestones with automatic progress tracking
          </div>
        </div>
        <button className="btn btn-primary" onClick={() => setModalOpen(true)}>
          <Plus size={16} /> New Goal
        </button>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {goals.length === 0 ? (
        <div className="card muted" style={{ textAlign: 'center', padding: 36 }}>
          No goals yet. Set a goal and break it down into milestones!
        </div>
      ) : (
        <div className="grid grid-2">
          {goals.map((g) => (
            <div key={g.goalId} className="card">
              <div className="row-between" style={{ marginBottom: 8 }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.1rem' }}>{g.goalName}</h3>
                  <div className="muted" style={{ fontSize: '0.82rem' }}>
                    {g.horizon === 'long_term' ? 'Long-Term' : 'Short-Term'}
                    {g.targetDate ? ` • Target ${g.targetDate}` : ''}
                    {` • ${g.linkedTasksCount} linked tasks`}
                  </div>
                </div>
                <div className="row">
                  <span className={`badge ${g.status === 'completed' ? 'badge-success' : ''}`}>
                    {g.progress}% ({g.status})
                  </span>
                  <button
                    className="btn btn-sm btn-danger"
                    onClick={() => setDeleteTarget(g)}
                    aria-label="Delete goal"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>

              {g.description && (
                <p className="muted" style={{ fontSize: '0.88rem', marginTop: 4, marginBottom: 10 }}>
                  {g.description}
                </p>
              )}

              <div className="progress-track" style={{ marginBottom: 14 }}>
                <div className="progress-fill" style={{ width: `${g.progress}%` }} />
              </div>

              <div className="grid" style={{ gap: 6 }}>
                {g.milestones.map((m) => (
                  <label key={m.milestoneId} className="row" style={{ fontSize: '0.88rem', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={m.status === 'completed'}
                      onChange={() => handleToggleMilestone(m.milestoneId)}
                    />
                    <span style={{ textDecoration: m.status === 'completed' ? 'line-through' : 'none' }}>
                      {m.title}
                    </span>
                  </label>
                ))}
              </div>

              <div className="row" style={{ marginTop: 12 }}>
                <input
                  className="input"
                  style={{ padding: '6px 10px', fontSize: '0.84rem' }}
                  placeholder="Add milestone..."
                  value={newMilestone[g.goalId] || ''}
                  onChange={(e) => setNewMilestone((prev) => ({ ...prev, [g.goalId]: e.target.value }))}
                  onKeyDown={(e) => e.key === 'Enter' && handleAddMilestone(g.goalId)}
                />
                <button className="btn btn-sm" onClick={() => handleAddMilestone(g.goalId)}>
                  Add
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={modalOpen} title="Create Goal" onClose={() => setModalOpen(false)}>
        <form className="grid" onSubmit={handleCreate}>
          <div className="field">
            <label>Goal Name</label>
            <input
              className="input"
              value={form.goalName}
              onChange={(e) => setForm({ ...form, goalName: e.target.value })}
              placeholder="e.g. Become proficient in C++"
              required
            />
          </div>
          <div className="field">
            <label>Description</label>
            <textarea
              className="textarea"
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </div>
          <div className="grid grid-2">
            <div className="field">
              <label>Horizon</label>
              <select
                className="select"
                value={form.horizon}
                onChange={(e) => setForm({ ...form, horizon: e.target.value })}
              >
                <option value="short_term">Short-Term</option>
                <option value="long_term">Long-Term</option>
              </select>
            </div>
            <div className="field">
              <label>Target Date</label>
              <input
                type="date"
                className="input"
                value={form.targetDate}
                onChange={(e) => setForm({ ...form, targetDate: e.target.value })}
              />
            </div>
          </div>
          <div className="field">
            <label>Milestones (one per line)</label>
            <textarea
              className="textarea"
              rows={4}
              value={form.milestonesText}
              onChange={(e) => setForm({ ...form, milestonesText: e.target.value })}
              placeholder="Learn basics&#10;Understand OOP&#10;Learn STL&#10;Build a project"
            />
          </div>
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <button type="button" className="btn" onClick={() => setModalOpen(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary">Create Goal</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Goal"
        message={`Delete goal "${deleteTarget?.goalName}" and all its milestones?`}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
