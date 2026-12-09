import React, { useEffect, useState } from 'react';
import { Bot, CalendarClock, CheckCircle2, Sparkles, Target, Wand2 } from 'lucide-react';
import { apiRequest } from '../api/client.js';
import { useToast } from '../context/ToastContext.jsx';

export function AiPlannerPage() {
  const toast = useToast();
  const [tab, setTab] = useState('goal');

  // Goal Planner state
  const [goalPrompt, setGoalPrompt] = useState('');
  const [goalDays, setGoalDays] = useState(7);
  const [goalPlan, setGoalPlan] = useState(null);
  const [includeHabit, setIncludeHabit] = useState(true);
  const [busyPlan, setBusyPlan] = useState(false);

  // Daily Scheduler state
  const [schedDate, setSchedDate] = useState(new Date().toISOString().slice(0, 10));
  const [startHour, setStartHour] = useState(9);
  const [endHour, setEndHour] = useState(20);
  const [scheduleProposal, setScheduleProposal] = useState(null);
  const [busySched, setBusySched] = useState(false);

  // Weekly Review state
  const [review, setReview] = useState(null);
  const [error, setError] = useState('');

  async function loadReview() {
    try {
      const data = await apiRequest('/ai/weekly-review');
      setReview(data);
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    if (tab === 'review' && !review) {
      loadReview();
    }
  }, [tab]);

  async function handleGenerateGoalPlan(e) {
    e.preventDefault();
    setError('');
    setBusyPlan(true);
    try {
      const plan = await apiRequest('/ai/goal-plan', {
        method: 'POST',
        body: { prompt: goalPrompt, days: Number(goalDays) },
      });
      setGoalPlan(plan);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyPlan(false);
    }
  }

  async function handleApplyGoalPlan() {
    if (!goalPlan) return;
    setBusyPlan(true);
    try {
      const res = await apiRequest('/ai/goal-plan/apply', {
        method: 'POST',
        body: { ...goalPlan, includeHabit },
      });
      toast.success(`Created goal "${res.goal.goalName}" with ${res.tasks.length} tasks!`);
      setGoalPlan(null);
      setGoalPrompt('');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyPlan(false);
    }
  }

  async function handleGenerateSchedule(e) {
    e.preventDefault();
    setError('');
    setBusySched(true);
    try {
      const data = await apiRequest('/ai/daily-schedule', {
        method: 'POST',
        body: { date: schedDate, startHour: Number(startHour), endHour: Number(endHour) },
      });
      setScheduleProposal(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusySched(false);
    }
  }

  async function handleApplySchedule() {
    if (!scheduleProposal?.proposedBlocks?.length) return;
    setBusySched(true);
    try {
      const res = await apiRequest('/ai/daily-schedule/apply', {
        method: 'POST',
        body: { blocks: scheduleProposal.proposedBlocks },
      });
      toast.success(`Scheduled ${res.scheduledCount} calendar blocks!`);
      setScheduleProposal(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusySched(false);
    }
  }

  return (
    <div className="grid" style={{ gap: 20 }}>
      <div className="hero-card row-between" style={{ flexWrap: 'wrap' }}>
        <div className="row">
          <div className="stat-icon">
            <Bot size={20} />
          </div>
          <div>
            <h1 style={{ margin: 0, fontSize: '1.5rem' }}>LifeFlow AI Planner</h1>
            <div className="muted" style={{ fontSize: '0.9rem' }}>
              Review and approve AI-generated goal roadmaps, conflict-free daily schedules, and weekly insights
            </div>
          </div>
        </div>
        <span className="badge">
          <Sparkles size={13} /> Human-in-the-Loop Approval
        </span>
      </div>

      <div className="tabs">
        <button className={`tab-btn ${tab === 'goal' ? 'active' : ''}`} onClick={() => setTab('goal')}>
          <Target size={15} /> Goal Breakdown
        </button>
        <button className={`tab-btn ${tab === 'schedule' ? 'active' : ''}`} onClick={() => setTab('schedule')}>
          <CalendarClock size={15} /> Smart Daily Schedule
        </button>
        <button className={`tab-btn ${tab === 'review' ? 'active' : ''}`} onClick={() => setTab('review')}>
          <Wand2 size={15} /> Weekly Review
        </button>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {tab === 'goal' && (
        <div className="grid grid-2" style={{ alignItems: 'start' }}>
          <form className="card grid" onSubmit={handleGenerateGoalPlan}>
            <h3 style={{ margin: 0 }}>Describe Your Objective</h3>
            <div className="field">
              <label>What do you want to achieve or learn?</label>
              <textarea
                className="textarea"
                rows={4}
                value={goalPrompt}
                onChange={(e) => setGoalPrompt(e.target.value)}
                placeholder="e.g. Master C++ STL and build a CLI project in 7 days"
                required
              />
            </div>
            <div className="field">
              <label>Timeframe (days)</label>
              <input
                type="number"
                className="input"
                min={3}
                max={60}
                value={goalDays}
                onChange={(e) => setGoalDays(e.target.value)}
              />
            </div>
            <button type="submit" className="btn btn-primary" disabled={busyPlan}>
              <Sparkles size={16} /> {busyPlan ? 'Generating Plan...' : 'Generate Plan Preview'}
            </button>
          </form>

          <div className="card">
            <h3 style={{ marginTop: 0 }}>Plan Preview (Nothing Saved Yet)</h3>
            {!goalPlan ? (
              <div className="muted">
                Submit a goal prompt on the left to preview milestones, daily tasks, and a supporting habit.
              </div>
            ) : (
              <div className="grid" style={{ gap: 12 }}>
                <div className="card-subtle">
                  <div className="row-between">
                    <strong>{goalPlan.goalName}</strong>
                    <span className="badge">Target {goalPlan.targetDate}</span>
                  </div>
                  <div className="muted" style={{ fontSize: '0.84rem', marginTop: 4 }}>
                    {goalPlan.description}
                  </div>
                </div>

                <div>
                  <div style={{ fontWeight: 600, fontSize: '0.86rem', marginBottom: 6 }}>Milestones</div>
                  <div className="grid" style={{ gap: 6 }}>
                    {goalPlan.milestones.map((m, idx) => (
                      <div key={idx} className="card-subtle row-between" style={{ padding: '8px 12px', fontSize: '0.85rem' }}>
                        <span>{m.title}</span>
                        <span className="muted">{m.dueDate}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <div style={{ fontWeight: 600, fontSize: '0.86rem', marginBottom: 6 }}>Daily Tasks</div>
                  <div className="grid" style={{ gap: 6 }}>
                    {goalPlan.tasks.map((t, idx) => (
                      <div key={idx} className="card-subtle row-between" style={{ padding: '8px 12px', fontSize: '0.85rem' }}>
                        <span>{t.title}</span>
                        <span className="badge">{t.dueDate}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {goalPlan.suggestedHabit && (
                  <label className="row card-subtle" style={{ cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={includeHabit}
                      onChange={(e) => setIncludeHabit(e.target.checked)}
                    />
                    <span>Also create daily habit: <strong>{goalPlan.suggestedHabit.habitName}</strong></span>
                  </label>
                )}

                <button className="btn btn-primary" onClick={handleApplyGoalPlan} disabled={busyPlan}>
                  <CheckCircle2 size={16} /> Approve & Save Goal + Tasks
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'schedule' && (
        <div className="grid grid-2" style={{ alignItems: 'start' }}>
          <form className="card grid" onSubmit={handleGenerateSchedule}>
            <h3 style={{ margin: 0 }}>Auto-Schedule Pending Tasks</h3>
            <p className="muted" style={{ margin: 0, fontSize: '0.88rem' }}>
              LifeFlow finds open gaps around your existing calendar events and slots your highest-priority tasks.
            </p>
            <div className="field">
              <label>Target Date</label>
              <input
                type="date"
                className="input"
                value={schedDate}
                onChange={(e) => setSchedDate(e.target.value)}
                required
              />
            </div>
            <div className="grid grid-2">
              <div className="field">
                <label>Workday Start (Hour)</label>
                <input
                  type="number"
                  className="input"
                  min={5}
                  max={20}
                  value={startHour}
                  onChange={(e) => setStartHour(e.target.value)}
                />
              </div>
              <div className="field">
                <label>Workday End (Hour)</label>
                <input
                  type="number"
                  className="input"
                  min={8}
                  max={23}
                  value={endHour}
                  onChange={(e) => setEndHour(e.target.value)}
                />
              </div>
            </div>
            <button type="submit" className="btn btn-primary" disabled={busySched}>
              <CalendarClock size={16} /> {busySched ? 'Analyzing Calendar...' : 'Propose Time Blocks'}
            </button>
          </form>

          <div className="card">
            <h3 style={{ marginTop: 0 }}>Proposed Calendar Blocks</h3>
            {!scheduleProposal ? (
              <div className="muted">Choose a date and generate proposed blocks to review before saving.</div>
            ) : scheduleProposal.proposedBlocks.length === 0 ? (
              <div className="muted">No pending tasks or open slots found for {scheduleProposal.date}.</div>
            ) : (
              <div className="grid" style={{ gap: 10 }}>
                {scheduleProposal.proposedBlocks.map((b, i) => (
                  <div key={i} className="card-subtle row-between">
                    <div>
                      <div style={{ fontWeight: 600 }}>{b.title}</div>
                      <div className="muted" style={{ fontSize: '0.8rem' }}>
                        {b.startTime.slice(11, 16)} – {b.endTime.slice(11, 16)} ({b.durationMinutes}m)
                      </div>
                    </div>
                    <span className={`badge badge-${b.priority.toLowerCase()}`}>{b.priority}</span>
                  </div>
                ))}
                <button className="btn btn-primary" onClick={handleApplySchedule} disabled={busySched}>
                  <CheckCircle2 size={16} /> Approve & Add to Calendar
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'review' && (
        <div className="card grid" style={{ gap: 16 }}>
          <div className="row-between">
            <div>
              <h3 style={{ margin: 0 }}>Cross-Module Weekly Synthesis</h3>
              <div className="muted" style={{ fontSize: '0.84rem' }}>{review?.period}</div>
            </div>
            <button className="btn btn-sm" onClick={loadReview}>Refresh Review</button>
          </div>
          {!review ? (
            <div className="muted">Generating weekly synthesis...</div>
          ) : (
            <div className="grid grid-2">
              <div className="card-subtle">
                <h4 style={{ marginTop: 0 }}>Highlights</h4>
                {review.highlights.length === 0 ? (
                  <div className="muted">Start completing tasks, habits, or focus sessions to see highlights.</div>
                ) : (
                  <ul style={{ margin: 0, paddingLeft: 18 }}>
                    {review.highlights.map((h, i) => <li key={i} style={{ marginBottom: 6 }}>{h}</li>)}
                  </ul>
                )}
              </div>
              <div className="card-subtle">
                <h4 style={{ marginTop: 0 }}>AI Recommendations</h4>
                <ul style={{ margin: 0, paddingLeft: 18 }}>
                  {review.recommendations.map((r, i) => <li key={i} style={{ marginBottom: 6 }}>{r}</li>)}
                </ul>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
