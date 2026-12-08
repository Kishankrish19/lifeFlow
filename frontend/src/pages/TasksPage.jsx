import React, { useEffect, useState } from 'react';
import { Check, Edit2, Plus, Repeat, Search, Trash2 } from 'lucide-react';
import { apiRequest } from '../api/client.js';
import { Modal } from '../components/Modal.jsx';
import { ConfirmDialog } from '../components/ConfirmDialog.jsx';

const EMPTY_FORM = {
  title: '',
  description: '',
  priority: 'Medium',
  status: 'Pending',
  categoryId: '',
  goalId: '',
  dueDate: '',
  dueTime: '',
  estimatedMinutes: 30,
  recurrenceType: 'none',
  subtasksText: '',
};

export function TasksPage() {
  const [tasks, setTasks] = useState([]);
  const [categories, setCategories] = useState([]);
  const [goals, setGoals] = useState([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [newSubtask, setNewSubtask] = useState({});
  const [error, setError] = useState('');

  async function loadData() {
    try {
      const qs = new URLSearchParams();
      if (statusFilter !== 'all') qs.set('status', statusFilter);
      if (priorityFilter !== 'all') qs.set('priority', priorityFilter);
      if (search.trim()) qs.set('search', search.trim());

      const [taskList, catList, goalList] = await Promise.all([
        apiRequest(`/tasks?${qs.toString()}`),
        apiRequest('/categories'),
        apiRequest('/goals'),
      ]);
      setTasks(taskList);
      setCategories(catList);
      setGoals(goalList);
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    loadData();
  }, [statusFilter, priorityFilter]);

  function openCreate() {
    setEditingTask(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  }

  function openEdit(t) {
    setEditingTask(t);
    setForm({
      title: t.title,
      description: t.description || '',
      priority: t.priority,
      status: t.status,
      categoryId: t.categoryId || '',
      goalId: t.goalId || '',
      dueDate: t.dueDate || '',
      dueTime: t.dueTime || '',
      estimatedMinutes: t.estimatedMinutes || 30,
      recurrenceType: t.recurrenceRule?.type || 'none',
      subtasksText: '',
    });
    setModalOpen(true);
  }

  async function handleSave(e) {
    e.preventDefault();
    setError('');
    const payload = {
      title: form.title,
      description: form.description,
      priority: form.priority,
      status: form.status,
      categoryId: form.categoryId ? Number(form.categoryId) : null,
      goalId: form.goalId ? Number(form.goalId) : null,
      dueDate: form.dueDate || null,
      dueTime: form.dueTime || null,
      estimatedMinutes: Number(form.estimatedMinutes || 30),
      recurrenceRule: { type: form.recurrenceType || 'none', interval: 1 },
    };

    try {
      if (editingTask) {
        await apiRequest(`/tasks/${editingTask.taskId}`, { method: 'PUT', body: payload });
      } else {
        const subtasks = form.subtasksText
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean);
        await apiRequest('/tasks', { method: 'POST', body: { ...payload, subtasks } });
      }
      setModalOpen(false);
      loadData();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleToggle(taskId) {
    await apiRequest(`/tasks/${taskId}/toggle`, { method: 'PATCH' });
    loadData();
  }

  async function handleToggleSubtask(subtaskId) {
    await apiRequest(`/subtasks/${subtaskId}`, { method: 'PUT', body: { toggle: true } });
    loadData();
  }

  async function handleAddSubtask(taskId) {
    const title = (newSubtask[taskId] || '').trim();
    if (!title) return;
    await apiRequest(`/tasks/${taskId}/subtasks`, { method: 'POST', body: { title } });
    setNewSubtask((prev) => ({ ...prev, [taskId]: '' }));
    loadData();
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    await apiRequest(`/tasks/${deleteTarget.taskId}`, { method: 'DELETE' });
    setDeleteTarget(null);
    loadData();
  }

  return (
    <div className="grid" style={{ gap: 18 }}>
      <div className="row-between" style={{ flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '1.5rem' }}>My Tasks</h1>
          <div className="muted" style={{ fontSize: '0.9rem' }}>
            Organize priorities, checklists, recurring tasks, and goal links
          </div>
        </div>
        <button className="btn btn-primary" onClick={openCreate}>
          <Plus size={16} /> Add Task
        </button>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {/* Filters */}
      <div className="card row" style={{ flexWrap: 'wrap' }}>
        <div className="row" style={{ flex: '1 1 220px' }}>
          <Search size={16} className="muted" />
          <input
            className="input"
            placeholder="Search tasks..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && loadData()}
          />
          <button className="btn btn-sm" onClick={loadData}>Search</button>
        </div>
        <select
          className="select"
          style={{ width: 160 }}
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="all">All Statuses</option>
          <option value="Pending">Pending</option>
          <option value="In Progress">In Progress</option>
          <option value="Completed">Completed</option>
        </select>
        <select
          className="select"
          style={{ width: 150 }}
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value)}
        >
          <option value="all">All Priorities</option>
          <option value="High">High</option>
          <option value="Medium">Medium</option>
          <option value="Low">Low</option>
        </select>
      </div>

      {/* Task List */}
      {tasks.length === 0 ? (
        <div className="card muted" style={{ textAlign: 'center', padding: 36 }}>
          No tasks match your current filters. Click "Add Task" to create one.
        </div>
      ) : (
        <div className="grid" style={{ gap: 12 }}>
          {tasks.map((t) => (
            <div key={t.taskId} className="card">
              <div className="row-between" style={{ alignItems: 'flex-start' }}>
                <div className="row" style={{ alignItems: 'flex-start', flex: 1 }}>
                  <button
                    className={`btn btn-sm ${t.status === 'Completed' ? 'btn-primary' : ''}`}
                    onClick={() => handleToggle(t.taskId)}
                    title="Toggle completion"
                  >
                    <Check size={15} />
                  </button>
                  <div style={{ flex: 1 }}>
                    <div
                      style={{
                        fontWeight: 600,
                        fontSize: '1rem',
                        textDecoration: t.status === 'Completed' ? 'line-through' : 'none',
                        opacity: t.status === 'Completed' ? 0.65 : 1,
                      }}
                    >
                      {t.title}
                    </div>
                    {t.description && (
                      <div className="muted" style={{ fontSize: '0.88rem', marginTop: 3 }}>
                        {t.description}
                      </div>
                    )}
                    <div className="row" style={{ flexWrap: 'wrap', marginTop: 8, gap: 6 }}>
                      <span className={`badge badge-${t.priority.toLowerCase()}`}>{t.priority}</span>
                      <span className="badge">{t.status}</span>
                      {t.categoryName && (
                        <span className="badge" style={{ borderLeft: `3px solid ${t.categoryColor || '#6366f1'}` }}>
                          {t.categoryName}
                        </span>
                      )}
                      {t.goalName && <span className="badge">Goal: {t.goalName}</span>}
                      {t.dueDate && (
                        <span className="muted" style={{ fontSize: '0.8rem' }}>
                          Due {t.dueDate}{t.dueTime ? ` ${t.dueTime}` : ''}
                        </span>
                      )}
                      {t.recurrenceRule?.type && t.recurrenceRule.type !== 'none' && (
                        <span className="badge">
                          <Repeat size={12} /> {t.recurrenceRule.type}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="row">
                  <button className="btn btn-sm" onClick={() => openEdit(t)} aria-label="Edit task">
                    <Edit2 size={14} />
                  </button>
                  <button
                    className="btn btn-sm btn-danger"
                    onClick={() => setDeleteTarget(t)}
                    aria-label="Delete task"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>

              {/* Subtasks */}
              <div style={{ marginTop: 12, paddingLeft: 40 }}>
                {t.subtasks?.map((s) => (
                  <label
                    key={s.subtaskId}
                    className="row"
                    style={{ fontSize: '0.86rem', marginBottom: 4, cursor: 'pointer' }}
                  >
                    <input
                      type="checkbox"
                      checked={s.isCompleted}
                      onChange={() => handleToggleSubtask(s.subtaskId)}
                    />
                    <span style={{ textDecoration: s.isCompleted ? 'line-through' : 'none' }}>
                      {s.title}
                    </span>
                  </label>
                ))}
                <div className="row" style={{ marginTop: 6, maxWidth: 340 }}>
                  <input
                    className="input"
                    style={{ padding: '5px 10px', fontSize: '0.82rem' }}
                    placeholder="Add subtask..."
                    value={newSubtask[t.taskId] || ''}
                    onChange={(e) => setNewSubtask((prev) => ({ ...prev, [t.taskId]: e.target.value }))}
                    onKeyDown={(e) => e.key === 'Enter' && handleAddSubtask(t.taskId)}
                  />
                  <button className="btn btn-sm" onClick={() => handleAddSubtask(t.taskId)}>
                    Add
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create/Edit Modal */}
      <Modal
        open={modalOpen}
        title={editingTask ? 'Edit Task' : 'Create Task'}
        onClose={() => setModalOpen(false)}
      >
        <form className="grid" onSubmit={handleSave}>
          <div className="field">
            <label>Title</label>
            <input
              className="input"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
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
              <label>Priority</label>
              <select
                className="select"
                value={form.priority}
                onChange={(e) => setForm({ ...form, priority: e.target.value })}
              >
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>
            </div>
            <div className="field">
              <label>Status</label>
              <select
                className="select"
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
              >
                <option value="Pending">Pending</option>
                <option value="In Progress">In Progress</option>
                <option value="Completed">Completed</option>
              </select>
            </div>
          </div>

          <div className="grid grid-2">
            <div className="field">
              <label>Category</label>
              <select
                className="select"
                value={form.categoryId}
                onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
              >
                <option value="">None</option>
                {categories.map((c) => (
                  <option key={c.categoryId} value={c.categoryId}>{c.name}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>Link to Goal</label>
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
          </div>

          <div className="grid grid-3">
            <div className="field">
              <label>Due Date</label>
              <input
                type="date"
                className="input"
                value={form.dueDate}
                onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Due Time</label>
              <input
                type="time"
                className="input"
                value={form.dueTime}
                onChange={(e) => setForm({ ...form, dueTime: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Recurrence</label>
              <select
                className="select"
                value={form.recurrenceType}
                onChange={(e) => setForm({ ...form, recurrenceType: e.target.value })}
              >
                <option value="none">One-time</option>
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
              </select>
            </div>
          </div>

          {!editingTask && (
            <div className="field">
              <label>Subtasks (one per line)</label>
              <textarea
                className="textarea"
                rows={2}
                value={form.subtasksText}
                onChange={(e) => setForm({ ...form, subtasksText: e.target.value })}
                placeholder="Outline section 1&#10;Write summary"
              />
            </div>
          )}

          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <button type="button" className="btn" onClick={() => setModalOpen(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary">Save Task</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Task"
        message={`Are you sure you want to delete "${deleteTarget?.title}"?`}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
