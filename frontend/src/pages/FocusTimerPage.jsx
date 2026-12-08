import React, { useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw, Square } from 'lucide-react';
import { apiRequest } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';

export function FocusTimerPage() {
  const { publicConfig } = useAuth();
  const [focusMinutes, setFocusMinutes] = useState(publicConfig.defaultFocusMinutes || 25);
  const [breakMinutes, setBreakMinutes] = useState(publicConfig.defaultBreakMinutes || 5);
  const [mode, setMode] = useState('focus'); // focus | short_break
  const [secondsLeft, setSecondsLeft] = useState((publicConfig.defaultFocusMinutes || 25) * 60);
  const [running, setRunning] = useState(false);
  const [selectedTaskId, setSelectedTaskId] = useState('');
  const [tasks, setTasks] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [statusMsg, setStatusMsg] = useState('');
  const startedAtRef = useRef(null);

  async function loadData() {
    const [taskList, sessionList] = await Promise.all([
      apiRequest('/tasks?status=Pending'),
      apiRequest('/focus/sessions'),
    ]);
    setTasks(taskList);
    setSessions(sessionList);
  }

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    if (!running) return undefined;
    const id = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(id);
          handleCompleteSession();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [running, mode, focusMinutes, breakMinutes, selectedTaskId]);

  async function handleCompleteSession() {
    setRunning(false);
    const duration = mode === 'focus' ? Number(focusMinutes) : Number(breakMinutes);
    await apiRequest('/focus/sessions', {
      method: 'POST',
      body: {
        taskId: selectedTaskId ? Number(selectedTaskId) : null,
        sessionType: mode,
        durationMinutes: duration,
        startedAt: startedAtRef.current,
        completed: true,
      },
    });
    setStatusMsg(`Recorded ${duration}-minute ${mode === 'focus' ? 'focus' : 'break'} session!`);
    startedAtRef.current = null;
    loadData();
    const nextMode = mode === 'focus' ? 'short_break' : 'focus';
    setMode(nextMode);
    setSecondsLeft((nextMode === 'focus' ? Number(focusMinutes) : Number(breakMinutes)) * 60);
  }

  function startTimer() {
    setStatusMsg('');
    if (!startedAtRef.current) startedAtRef.current = new Date().toISOString();
    setRunning(true);
  }

  function resetTimer(targetMode = mode) {
    setRunning(false);
    startedAtRef.current = null;
    setMode(targetMode);
    setSecondsLeft((targetMode === 'focus' ? Number(focusMinutes) : Number(breakMinutes)) * 60);
  }

  async function logCompletedNow() {
    const elapsedMin = Math.max(
      1,
      Math.round(((mode === 'focus' ? focusMinutes : breakMinutes) * 60 - secondsLeft) / 60) || Number(focusMinutes)
    );
    await apiRequest('/focus/sessions', {
      method: 'POST',
      body: {
        taskId: selectedTaskId ? Number(selectedTaskId) : null,
        sessionType: mode,
        durationMinutes: elapsedMin,
        startedAt: startedAtRef.current,
        completed: true,
      },
    });
    setRunning(false);
    startedAtRef.current = null;
    setStatusMsg(`Saved ${elapsedMin}-minute session.`);
    loadData();
    resetTimer(mode);
  }

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const secs = String(secondsLeft % 60).padStart(2, '0');

  return (
    <div className="grid grid-2" style={{ gap: 20, alignItems: 'start' }}>
      <div className="card" style={{ textAlign: 'center', padding: 28 }}>
        <div className="row" style={{ justifyContent: 'center', marginBottom: 16 }}>
          <button
            className={`btn btn-sm ${mode === 'focus' ? 'btn-primary' : ''}`}
            onClick={() => resetTimer('focus')}
          >
            Focus ({focusMinutes}m)
          </button>
          <button
            className={`btn btn-sm ${mode === 'short_break' ? 'btn-primary' : ''}`}
            onClick={() => resetTimer('short_break')}
          >
            Break ({breakMinutes}m)
          </button>
        </div>

        <div
          style={{
            fontSize: '4rem',
            fontWeight: 800,
            letterSpacing: '0.04em',
            margin: '18px 0',
            color: 'var(--accent)',
          }}
        >
          {mins}:{secs}
        </div>

        <div className="row" style={{ justifyContent: 'center', marginBottom: 20 }}>
          {!running ? (
            <button className="btn btn-primary" onClick={startTimer}>
              <Play size={16} /> Start
            </button>
          ) : (
            <button className="btn" onClick={() => setRunning(false)}>
              <Pause size={16} /> Pause
            </button>
          )}
          <button className="btn" onClick={() => resetTimer(mode)}>
            <RotateCcw size={16} /> Reset
          </button>
          <button className="btn" onClick={logCompletedNow}>
            <Square size={16} /> Save & Finish
          </button>
        </div>

        {statusMsg && <div className="alert alert-success" style={{ marginBottom: 14 }}>{statusMsg}</div>}

        <div className="grid grid-3" style={{ textAlign: 'left' }}>
          <div className="field">
            <label>Focus (min)</label>
            <input
              type="number"
              className="input"
              min={1}
              max={180}
              value={focusMinutes}
              onChange={(e) => {
                setFocusMinutes(e.target.value);
                if (!running && mode === 'focus') setSecondsLeft(Number(e.target.value || 1) * 60);
              }}
            />
          </div>
          <div className="field">
            <label>Break (min)</label>
            <input
              type="number"
              className="input"
              min={1}
              max={60}
              value={breakMinutes}
              onChange={(e) => {
                setBreakMinutes(e.target.value);
                if (!running && mode === 'short_break') setSecondsLeft(Number(e.target.value || 1) * 60);
              }}
            />
          </div>
          <div className="field">
            <label>Link to Task</label>
            <select
              className="select"
              value={selectedTaskId}
              onChange={(e) => setSelectedTaskId(e.target.value)}
            >
              <option value="">General Focus</option>
              {tasks.map((t) => (
                <option key={t.taskId} value={t.taskId}>{t.title}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0 }}>Recent Focus Sessions</h3>
        {sessions.length === 0 ? (
          <div className="muted">No completed sessions yet.</div>
        ) : (
          <div className="grid" style={{ gap: 8 }}>
            {sessions.map((s) => (
              <div key={s.sessionId} className="card-subtle row-between">
                <div>
                  <div style={{ fontWeight: 600, fontSize: '0.92rem' }}>
                    {s.sessionType === 'focus' ? 'Focus Session' : 'Break'}
                    {s.taskTitle ? ` — ${s.taskTitle}` : ''}
                  </div>
                  <div className="muted" style={{ fontSize: '0.78rem' }}>
                    {new Date(s.startedAt).toLocaleString()}
                  </div>
                </div>
                <span className="badge">{s.durationMinutes} min</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
