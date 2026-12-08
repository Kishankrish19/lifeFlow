import { getDb } from '../config/db.js';
import { decrypt } from './cryptoService.js';
import { awardPoints, evaluateFocusAchievements } from './gamificationService.js';
import { AppError } from '../utils/errors.js';
import { nowIso } from '../utils/dates.js';

export function listFocusSessions(userId, { limit = 50 } = {}) {
  const db = getDb();
  const rows = db
    .prepare(`
      SELECT fs.*, t.title_enc AS task_title_enc
      FROM focus_sessions fs
      LEFT JOIN tasks t ON t.task_id = fs.task_id AND t.user_id = fs.user_id
      WHERE fs.user_id = ?
      ORDER BY fs.started_at DESC
      LIMIT ?
    `)
    .all(userId, Math.min(200, Number(limit || 50)));

  return rows.map((r) => ({
    sessionId: r.session_id,
    taskId: r.task_id,
    taskTitle: r.task_title_enc ? decrypt(r.task_title_enc) : null,
    sessionType: r.session_type,
    durationMinutes: r.duration_minutes,
    startedAt: r.started_at,
    endedAt: r.ended_at,
    completed: Boolean(r.completed),
  }));
}

export function recordFocusSession(
  userId,
  { taskId = null, sessionType = 'focus', durationMinutes = 25, startedAt = null, endedAt = null, completed = true }
) {
  const mins = Number(durationMinutes);
  if (!mins || mins < 1 || mins > 360) {
    throw new AppError(400, 'Duration must be between 1 and 360 minutes', 'VALIDATION_ERROR');
  }
  const validType = ['focus', 'short_break', 'long_break'].includes(sessionType) ? sessionType : 'focus';

  const db = getDb();
  if (taskId) {
    const t = db.prepare('SELECT task_id FROM tasks WHERE task_id = ? AND user_id = ?').get(taskId, userId);
    if (!t) throw new AppError(400, 'Linked task not found', 'INVALID_TASK');
  }

  const endIso = endedAt ? new Date(endedAt).toISOString() : nowIso();
  const startIso = startedAt
    ? new Date(startedAt).toISOString()
    : new Date(new Date(endIso).getTime() - mins * 60 * 1000).toISOString();

  const info = db
    .prepare(`
      INSERT INTO focus_sessions (user_id, task_id, session_type, duration_minutes, started_at, ended_at, completed)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `)
    .run(userId, taskId || null, validType, mins, startIso, endIso, completed ? 1 : 0);

  if (validType === 'focus' && completed) {
    awardPoints(userId, 15);
    evaluateFocusAchievements(userId);
  }

  const row = db
    .prepare(`
      SELECT fs.*, t.title_enc AS task_title_enc
      FROM focus_sessions fs
      LEFT JOIN tasks t ON t.task_id = fs.task_id
      WHERE fs.session_id = ?
    `)
    .get(info.lastInsertRowid);

  return {
    sessionId: row.session_id,
    taskId: row.task_id,
    taskTitle: row.task_title_enc ? decrypt(row.task_title_enc) : null,
    sessionType: row.session_type,
    durationMinutes: row.duration_minutes,
    startedAt: row.started_at,
    endedAt: row.ended_at,
    completed: Boolean(row.completed),
  };
}
