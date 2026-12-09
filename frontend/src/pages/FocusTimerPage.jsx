import React, { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Pause, Play, RotateCcw, Square } from 'lucide-react';
import { apiRequest } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';

const PRESETS = [
  { label: 'Classic 25/5', focus: 25, brk: 5 },
  { label: 'Deep Work 50/10', focus: 50, brk: 10 },
  { label: 'Sprint 15/3', focus: 15, brk: 3 },
];

export function FocusTimerPage() {
  const { publicConfig } = useAuth();
  const toast = useToast();
  const [params] = useSearchParams();
  const [focusMinutes, setFocusMinutes] = useState(publicConfig.defaultFocusMinutes || 25);
  const [breakMinutes, setBreakMinutes] = useState(publicConfig.defaultBreakMinutes || 5);
  const [mode, setMode] = useState('focus');
  const [secondsLeft, setSecondsLeft] = useState((publicConfig.defaultFocusMinutes || 25) * 60);
  const [running, setRunning] = useState(false);
  const [selectedTaskId, setSelectedTaskId] = useState(params.get('taskId') || '');
  const [tasks, setTasks] = useState([]);
  const [sessions, setSessions] = useState([]);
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
    toast.success(`Recorded ${duration}-minute ${mode === 'focus' ? 'focus' : 'break'} session!`);
    startedAtRef.current = null;
    loadData();
    const nextMode = mode === 'focus' ? 'short_break' : 'focus';
    setMode(nextMode);
    setSecondsLeft((nextMode === 'focus' ? Number(focusMinutes) : Number(breakMinutes)) * 60);
  }

  function startTimer() {
    if (!startedAtRef.current) startedAtRef.current = new Date().toISOString();
    setRunning(true);
  }

  function resetTimer(targetMode = mode, fMin = focusMinutes, bMin = breakMinutes) {
    setRunning(false);
    startedAtRef.current = null;
    setMode(targetMode);
    setSecondsLeft((targetMode === 'focus' ? Number(fMin) : Number(bMin)) * 60);
  }

  function applyPreset(p) {
    setFocusMinutes(p.focus);
    setBreakMinutes(p.brk);
    resetTimer('focus', p.focus, p.brk);
  }

  async function logCompletedNow() {
    const totalSec = (mode === 'focus' ? Number(focusMinutes) : Number(breakMinutes)) * 60;
    const elapsedMin = Math.max(1, Math.round((totalSec - secondsLeft) / 60) || Number(focusMinutes));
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
    toast.success(`Saved ${elapsedMin}-minute session`);
    resetTimer(mode);
    loadData();
  }

  const totalDurationSec = Math.max(1, (mode === 'focus' ? Number(focusMinutes) : Number(breakMinutes)) * 60);
  const progressRatio = Math.max(0, Math.min(1, secondsLeft / totalDurationSec));
  const radius = 92;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - progressRatio);

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const secs = String(secondsLeft % 60).padStart(2, '0');
  const totalFocusMinutes = sessions
    .filter((s) => s.sessionType === 'focus' && s.completed)
    .reduce((sum, s) => sum + s.durationMinutes, 0);

  return (
    <div className="grid grid-2" style={{ gap: 20, alignItems: 'start' }}>
      <div className="card" style={{ textAlign: 'center', padding: 28 }}>
        <div className="row" style={{ justifyContent: 'center', marginBottom: 12, flexWrap: 'wrap' }}>
          {PRESETS.map((p) => (
            <button key={p.label} className="btn btn-sm" onClick={() => applyPreset(p)}>
              {p.label}
            </button>
          ))}
        </div>

        <div className="row" style={{ justifyContent: 'center', marginBottom: 14 }}>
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

        {/* SVG Circular Progress Ring */}
        <div style={{ position: 'relative', width: 220, height: 220, margin: '10px auto 18px' }}>
          <svg width="220" height="220" style={{ transform: 'rotate(-90deg)' }}>
            <circle
              cx="110"
              cy="110"
              r={radius}
              fill="none"
              stroke="var(--border-strong)"
              strokeWidth="10"
            />
            <circle
              cx="110"
              cy="110"
              r={radius}
              fill="none"
              stroke={mode === 'focus' ? 'var(--accent)' : 'var(--success)'}
              strokeWidth="10"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              style={{ transition: 'stroke-dashoffset 0.4s linear' }}
            />
          </svg>
          <div
            style={{
              position: 'absolute',
              inset: 0,
              display: 'grid',
              placeItems: 'center',
            }}
          >
            <div>
              <div style={{ fontSize: '2.7rem', fontWeight: 800, fontFamily: 'JetBrains Mono, monospace' }}>
                {mins}:{secs}
              </div>
              <div className="muted" style={{ fontSize: '0.78rem', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                {mode === 'focus' ? 'Deep Focus' : 'Recovery Break'}
              </div>
            </div>
          </div>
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
        <div className="row-between" style={{ marginBottom: 14 }}>
          <h3 style={{ margin: 0 }}>Session History</h3>
          <span className="badge">{totalFocusMinutes}m focused</span>
        </div>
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
