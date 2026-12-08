import React, { useEffect, useState } from 'react';
import { apiRequest } from '../api/client.js';

function todayStr() {
  const dt = new Date();
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

export function JournalPage() {
  const [selectedDate, setSelectedDate] = useState(todayStr());
  const [form, setForm] = useState({
    accomplished: '',
    learned: '',
    improveNext: '',
    content: '',
    mood: 'Focused',
  });
  const [history, setHistory] = useState([]);
  const [savedMsg, setSavedMsg] = useState('');
  const [error, setError] = useState('');

  async function loadEntry(date) {
    try {
      const entry = await apiRequest(`/journal/${date}`);
      if (entry) {
        setForm({
          accomplished: entry.accomplished || '',
          learned: entry.learned || '',
          improveNext: entry.improveNext || '',
          content: entry.content || '',
          mood: entry.mood || 'Focused',
        });
      } else {
        setForm({ accomplished: '', learned: '', improveNext: '', content: '', mood: 'Focused' });
      }
    } catch (err) {
      setError(err.message);
    }
  }

  async function loadHistory() {
    try {
      setHistory(await apiRequest('/journal'));
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    loadEntry(selectedDate);
    loadHistory();
  }, [selectedDate]);

  async function handleSave(e) {
    e.preventDefault();
    setSavedMsg('');
    setError('');
    try {
      await apiRequest(`/journal/${selectedDate}`, { method: 'PUT', body: form });
      setSavedMsg(`Saved encrypted journal entry for ${selectedDate}`);
      loadHistory();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="grid grid-2" style={{ gap: 20, alignItems: 'start' }}>
      <div className="card">
        <div className="row-between" style={{ marginBottom: 14 }}>
          <div>
            <h1 style={{ margin: 0, fontSize: '1.45rem' }}>Daily Journal</h1>
            <div className="muted" style={{ fontSize: '0.86rem' }}>
              Encrypted reflection on progress & learning
            </div>
          </div>
          <input
            type="date"
            className="input"
            style={{ width: 165 }}
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
          />
        </div>

        {error && <div className="alert alert-error" style={{ marginBottom: 12 }}>{error}</div>}
        {savedMsg && <div className="alert alert-success" style={{ marginBottom: 12 }}>{savedMsg}</div>}

        <form className="grid" onSubmit={handleSave}>
          <div className="field">
            <label>Mood / Energy</label>
            <select
              className="select"
              value={form.mood}
              onChange={(e) => setForm({ ...form, mood: e.target.value })}
            >
              <option value="Focused">Focused</option>
              <option value="Energized">Energized</option>
              <option value="Calm">Calm</option>
              <option value="Tired">Tired</option>
              <option value="Stressed">Stressed</option>
            </select>
          </div>
          <div className="field">
            <label>What did you accomplish today?</label>
            <textarea
              className="textarea"
              rows={2}
              value={form.accomplished}
              onChange={(e) => setForm({ ...form, accomplished: e.target.value })}
            />
          </div>
          <div className="field">
            <label>What did you learn?</label>
            <textarea
              className="textarea"
              rows={2}
              value={form.learned}
              onChange={(e) => setForm({ ...form, learned: e.target.value })}
            />
          </div>
          <div className="field">
            <label>What do you want to improve tomorrow?</label>
            <textarea
              className="textarea"
              rows={2}
              value={form.improveNext}
              onChange={(e) => setForm({ ...form, improveNext: e.target.value })}
            />
          </div>
          <div className="field">
            <label>Freeform Notes</label>
            <textarea
              className="textarea"
              rows={4}
              value={form.content}
              onChange={(e) => setForm({ ...form, content: e.target.value })}
            />
          </div>
          <button type="submit" className="btn btn-primary">Save Journal Entry</button>
        </form>
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0 }}>Previous Entries</h3>
        {history.length === 0 ? (
          <div className="muted">No past entries yet.</div>
        ) : (
          <div className="grid" style={{ gap: 10 }}>
            {history.map((item) => (
              <div
                key={item.entryId}
                className="card-subtle"
                style={{ cursor: 'pointer', borderColor: item.entryDate === selectedDate ? 'var(--accent)' : undefined }}
                onClick={() => setSelectedDate(item.entryDate)}
              >
                <div className="row-between" style={{ marginBottom: 4 }}>
                  <strong>{item.entryDate}</strong>
                  {item.mood && <span className="badge">{item.mood}</span>}
                </div>
                <div className="muted" style={{ fontSize: '0.85rem' }}>
                  {item.accomplished || item.content || 'Reflection recorded'}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
