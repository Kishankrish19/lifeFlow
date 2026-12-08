import React, { useEffect, useState } from 'react';
import { Edit2, Pin, Plus, Search, Trash2 } from 'lucide-react';
import { apiRequest } from '../api/client.js';
import { Modal } from '../components/Modal.jsx';
import { ConfirmDialog } from '../components/ConfirmDialog.jsx';

export function NotesPage() {
  const [notes, setNotes] = useState([]);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [form, setForm] = useState({ title: '', content: '', category: 'Work', tags: '', isPinned: false });
  const [error, setError] = useState('');

  async function loadNotes() {
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (categoryFilter !== 'all') qs.set('category', categoryFilter);
      setNotes(await apiRequest(`/notes?${qs.toString()}`));
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    loadNotes();
  }, [categoryFilter]);

  function openNew() {
    setEditing(null);
    setForm({ title: '', content: '', category: 'Work', tags: '', isPinned: false });
    setModalOpen(true);
  }

  function openEdit(n) {
    setEditing(n);
    setForm({
      title: n.title,
      content: n.content,
      category: n.category || 'General',
      tags: (n.tags || []).join(', '),
      isPinned: n.isPinned,
    });
    setModalOpen(true);
  }

  async function handleSave(e) {
    e.preventDefault();
    try {
      if (editing) {
        await apiRequest(`/notes/${editing.noteId}`, { method: 'PUT', body: form });
      } else {
        await apiRequest('/notes', { method: 'POST', body: form });
      }
      setModalOpen(false);
      loadNotes();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleTogglePin(n) {
    await apiRequest(`/notes/${n.noteId}`, { method: 'PUT', body: { isPinned: !n.isPinned } });
    loadNotes();
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    await apiRequest(`/notes/${deleteTarget.noteId}`, { method: 'DELETE' });
    setDeleteTarget(null);
    loadNotes();
  }

  const categories = ['all', 'Work', 'Personal', 'Learning', 'Project Ideas', 'Meeting', 'General'];

  return (
    <div className="grid" style={{ gap: 18 }}>
      <div className="row-between" style={{ flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '1.5rem' }}>Encrypted Notes</h1>
          <div className="muted" style={{ fontSize: '0.9rem' }}>
            Pin, tag, and search work, learning, and meeting notes
          </div>
        </div>
        <button className="btn btn-primary" onClick={openNew}>
          <Plus size={16} /> New Note
        </button>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="card row" style={{ flexWrap: 'wrap' }}>
        <div className="row" style={{ flex: '1 1 240px' }}>
          <Search size={16} className="muted" />
          <input
            className="input"
            placeholder="Search notes or tags..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && loadNotes()}
          />
          <button className="btn btn-sm" onClick={loadNotes}>Search</button>
        </div>
        <select
          className="select"
          style={{ width: 170 }}
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
        >
          {categories.map((c) => (
            <option key={c} value={c}>{c === 'all' ? 'All Categories' : c}</option>
          ))}
        </select>
      </div>

      {notes.length === 0 ? (
        <div className="card muted" style={{ textAlign: 'center', padding: 36 }}>
          No notes found. Capture ideas, meeting notes, or study takeaways!
        </div>
      ) : (
        <div className="grid grid-3">
          {notes.map((n) => (
            <div key={n.noteId} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div className="row-between">
                <span className="badge">{n.category}</span>
                <div className="row">
                  <button
                    className={`btn btn-sm ${n.isPinned ? 'btn-primary' : ''}`}
                    onClick={() => handleTogglePin(n)}
                    title="Pin note"
                  >
                    <Pin size={13} />
                  </button>
                  <button className="btn btn-sm" onClick={() => openEdit(n)} aria-label="Edit note">
                    <Edit2 size={13} />
                  </button>
                  <button className="btn btn-sm btn-danger" onClick={() => setDeleteTarget(n)} aria-label="Delete note">
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
              <h3 style={{ margin: 0, fontSize: '1.04rem' }}>{n.title}</h3>
              <p className="muted" style={{ margin: 0, whiteSpace: 'pre-wrap', fontSize: '0.88rem', flex: 1 }}>
                {n.content}
              </p>
              {n.tags?.length > 0 && (
                <div className="row" style={{ flexWrap: 'wrap', gap: 5 }}>
                  {n.tags.map((tag) => (
                    <span key={tag} className="badge" style={{ fontSize: '0.72rem' }}>#{tag}</span>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <Modal open={modalOpen} title={editing ? 'Edit Note' : 'Create Note'} onClose={() => setModalOpen(false)}>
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
          <div className="grid grid-2">
            <div className="field">
              <label>Category</label>
              <select
                className="select"
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
              >
                {categories.filter((c) => c !== 'all').map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>Tags (comma separated)</label>
              <input
                className="input"
                value={form.tags}
                onChange={(e) => setForm({ ...form, tags: e.target.value })}
                placeholder="cpp, architecture"
              />
            </div>
          </div>
          <div className="field">
            <label>Content</label>
            <textarea
              className="textarea"
              rows={6}
              value={form.content}
              onChange={(e) => setForm({ ...form, content: e.target.value })}
            />
          </div>
          <label className="row" style={{ cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={form.isPinned}
              onChange={(e) => setForm({ ...form, isPinned: e.target.checked })}
            />
            <span>Pin this note to the top</span>
          </label>
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <button type="button" className="btn" onClick={() => setModalOpen(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary">Save Note</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Note"
        message={`Delete "${deleteTarget?.title}"?`}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
