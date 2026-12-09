import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus, Trash2 } from 'lucide-react';
import { apiRequest } from '../api/client.js';
import { useToast } from '../context/ToastContext.jsx';
import { Modal } from '../components/Modal.jsx';
import { ConfirmDialog } from '../components/ConfirmDialog.jsx';

function toLocalDateStr(dt) {
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function toLocalInputValue(iso) {
  const dt = new Date(iso);
  const offset = dt.getTimezoneOffset();
  const local = new Date(dt.getTime() - offset * 60000);
  return local.toISOString().slice(0, 16);
}

const WEEK_HEADERS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function CalendarPage() {
  const toast = useToast();
  const [view, setView] = useState('month');
  const [cursor, setCursor] = useState(new Date());
  const [events, setEvents] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [form, setForm] = useState({
    title: '',
    description: '',
    startTime: '',
    endTime: '',
    taskId: '',
    reminderMinutesBefore: 15,
  });
  const [error, setError] = useState('');

  async function loadCalendar() {
    try {
      const [evList, taskList] = await Promise.all([apiRequest('/events'), apiRequest('/tasks')]);
      setEvents(evList);
      setTasks(taskList);
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    loadCalendar();
  }, []);

  function openNewEvent(dateStr = toLocalDateStr(cursor)) {
    setEditingEvent(null);
    setForm({
      title: '',
      description: '',
      startTime: `${dateStr}T09:00`,
      endTime: `${dateStr}T10:00`,
      taskId: '',
      reminderMinutesBefore: 15,
    });
    setModalOpen(true);
  }

  function openEditEvent(ev) {
    setEditingEvent(ev);
    setForm({
      title: ev.title,
      description: ev.description || '',
      startTime: toLocalInputValue(ev.startTime),
      endTime: toLocalInputValue(ev.endTime),
      taskId: ev.taskId || '',
      reminderMinutesBefore: ev.reminderMinutesBefore ?? 15,
    });
    setModalOpen(true);
  }

  async function handleSaveEvent(e) {
    e.preventDefault();
    setError('');
    try {
      const payload = {
        title: form.title,
        description: form.description,
        startTime: new Date(form.startTime).toISOString(),
        endTime: new Date(form.endTime).toISOString(),
        taskId: form.taskId ? Number(form.taskId) : null,
        reminderMinutesBefore: Number(form.reminderMinutesBefore),
      };
      if (editingEvent) {
        await apiRequest(`/events/${editingEvent.eventId}`, { method: 'PUT', body: payload });
        toast.success('Event updated');
      } else {
        await apiRequest('/events', { method: 'POST', body: payload });
        toast.success('Event scheduled');
      }
      setModalOpen(false);
      loadCalendar();
    } catch (err) {
      setError(err.message);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    await apiRequest(`/events/${deleteTarget.eventId}`, { method: 'DELETE' });
    toast.info('Event deleted');
    setDeleteTarget(null);
    setModalOpen(false);
    loadCalendar();
  }

  function shiftDate(delta) {
    const next = new Date(cursor);
    if (view === 'month') next.setMonth(next.getMonth() + delta);
    else if (view === 'week') next.setDate(next.getDate() + delta * 7);
    else next.setDate(next.getDate() + delta);
    setCursor(next);
  }

  const dates = [];
  if (view === 'month') {
    const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
    const gridStart = new Date(first);
    gridStart.setDate(first.getDate() - first.getDay());
    for (let i = 0; i < 35; i += 1) {
      const d = new Date(gridStart);
      d.setDate(gridStart.getDate() + i);
      dates.push(d);
    }
  } else if (view === 'week') {
    const start = new Date(cursor);
    start.setDate(cursor.getDate() - cursor.getDay());
    for (let i = 0; i < 7; i += 1) {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      dates.push(d);
    }
  } else {
    dates.push(new Date(cursor));
  }

  const todayStr = toLocalDateStr(new Date());

  return (
    <div className="grid" style={{ gap: 18 }}>
      <div className="row-between" style={{ flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '1.5rem' }}>Smart Calendar</h1>
          <div className="muted" style={{ fontSize: '0.9rem' }}>
            {cursor.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
          </div>
        </div>
        <div className="row" style={{ flexWrap: 'wrap' }}>
          <button className="btn btn-sm" onClick={() => shiftDate(-1)}><ChevronLeft size={16} /></button>
          <button className="btn btn-sm" onClick={() => setCursor(new Date())}>Today</button>
          <button className="btn btn-sm" onClick={() => shiftDate(1)}><ChevronRight size={16} /></button>
          {['month', 'week', 'day'].map((v) => (
            <button
              key={v}
              className={`btn btn-sm ${view === v ? 'btn-primary' : ''}`}
              onClick={() => setView(v)}
            >
              {v[0].toUpperCase() + v.slice(1)}
            </button>
          ))}
          <button className="btn btn-primary btn-sm" onClick={() => openNewEvent()}>
            <Plus size={15} /> Add Event
          </button>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {view !== 'day' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 10 }}>
          {WEEK_HEADERS.map((h) => (
            <div key={h} className="muted" style={{ fontSize: '0.78rem', fontWeight: 700, paddingLeft: 6 }}>
              {h}
            </div>
          ))}
        </div>
      )}

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: view === 'day' ? '1fr' : 'repeat(7, minmax(0, 1fr))',
          gap: 10,
        }}
      >
        {dates.map((d) => {
          const dStr = toLocalDateStr(d);
          const dayEvents = events.filter((e) => toLocalDateStr(new Date(e.startTime)) === dStr);
          const dayTasks = tasks.filter((t) => t.dueDate === dStr);
          const isToday = dStr === todayStr;

          return (
            <div
              key={dStr}
              className="card"
              style={{
                minHeight: view === 'day' ? 240 : 124,
                padding: 10,
                borderColor: isToday ? 'var(--accent)' : undefined,
              }}
            >
              <div className="row-between" style={{ marginBottom: 6 }}>
                <span style={{ fontWeight: isToday ? 700 : 500, fontSize: '0.84rem' }}>
                  {view === 'month'
                    ? d.getDate()
                    : d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}
                </span>
                <button className="btn btn-sm" style={{ padding: '2px 7px' }} onClick={() => openNewEvent(dStr)}>
                  +
                </button>
              </div>
              <div className="grid" style={{ gap: 4 }}>
                {dayEvents.map((ev) => (
                  <button
                    key={ev.eventId}
                    type="button"
                    onClick={() => openEditEvent(ev)}
                    className="card-subtle"
                    style={{
                      padding: '5px 7px',
                      fontSize: '0.76rem',
                      borderLeft: '3px solid var(--accent)',
                      textAlign: 'left',
                      cursor: 'pointer',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {new Date(ev.startTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} {ev.title}
                  </button>
                ))}
                {dayTasks.map((t) => (
                  <div
                    key={`t-${t.taskId}`}
                    className="card-subtle"
                    style={{ padding: '4px 6px', fontSize: '0.75rem', borderLeft: '3px solid var(--success)' }}
                  >
                    Task: {t.title}
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      <Modal
        open={modalOpen}
        title={editingEvent ? 'Edit Event' : 'Schedule Event'}
        onClose={() => setModalOpen(false)}
      >
        <form className="grid" onSubmit={handleSaveEvent}>
          <div className="field">
            <label>Event Title</label>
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
              <label>Start Time</label>
              <input
                type="datetime-local"
                className="input"
                value={form.startTime}
                onChange={(e) => setForm({ ...form, startTime: e.target.value })}
                required
              />
            </div>
            <div className="field">
              <label>End Time</label>
              <input
                type="datetime-local"
                className="input"
                value={form.endTime}
                onChange={(e) => setForm({ ...form, endTime: e.target.value })}
                required
              />
            </div>
          </div>
          <div className="grid grid-2">
            <div className="field">
              <label>Associate Task (optional)</label>
              <select
                className="select"
                value={form.taskId}
                onChange={(e) => setForm({ ...form, taskId: e.target.value })}
              >
                <option value="">None</option>
                {tasks.map((t) => (
                  <option key={t.taskId} value={t.taskId}>{t.title}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>Reminder (minutes before)</label>
              <input
                type="number"
                className="input"
                min={0}
                value={form.reminderMinutesBefore}
                onChange={(e) => setForm({ ...form, reminderMinutesBefore: e.target.value })}
              />
            </div>
          </div>
          <div className="row-between">
            {editingEvent ? (
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={() => setDeleteTarget(editingEvent)}
              >
                <Trash2 size={14} /> Delete
              </button>
            ) : <span />}
            <div className="row">
              <button type="button" className="btn" onClick={() => setModalOpen(false)}>Cancel</button>
              <button type="submit" className="btn btn-primary">
                {editingEvent ? 'Save Changes' : 'Create Event'}
              </button>
            </div>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Event"
        message={`Delete "${deleteTarget?.title}" from your calendar?`}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
